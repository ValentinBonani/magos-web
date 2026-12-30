import { randomBytes } from "node:crypto";
import { and, eq, gte, inArray, isNull, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  consumables,
  orderItems,
  orderPayments,
  orders,
  products,
  type CounterPaymentMethod,
  type Order,
  type OrderStatus,
  type PaymentMethod,
} from "@/db/schema";
import { emailKey, isBlocked, phoneKey } from "@/lib/contacts";
import { formatPrice } from "@/lib/format";
import { sendGiftCardPurchaseEmails } from "@/lib/gift-card-emails";
import {
  activateGiftCard,
  activateOrderGiftCards,
  createGiftCard,
  GiftCardError,
  returnGiftCardUses,
  spendGiftCard,
  spendOrderGiftCardAgain,
  usableGiftCard,
  voidOrderGiftCards,
} from "@/lib/gift-cards";
import { createPreference, getPayment, refundPayment } from "@/lib/mercadopago";
import {
  sendAdminRefundFailedEmail,
  sendCashConfirmedEmail,
  sendPaidOrderEmail,
  sendMpRefundedEmail,
  sendOrderCancelledEmail,
  sendOrderCreatedEmail,
  sendAdminNewOrderEmail,
  sendPaymentConfirmedEmail,
  sendReadyForPickupEmail,
  sendTransferReminderEmail,
} from "@/lib/order-emails";
import {
  CASH_CONFIRMATION_MS,
  amountDue,
  MAX_CART_UNITS,
  MAX_PENDING_PER_CONTACT,
  MAX_PENDING_PER_IP,
  MP_RESERVATION_MS,
  PENDING_STATUSES,
  splitPayment,
  splitWebPayment,
  TRANSFER_REMINDER_AFTER_MS,
  TRANSFER_RESERVATION_MS,
  type PaymentPartInput,
} from "@/lib/order-rules";
import { discountFor, getSettings } from "@/lib/settings";

// Lógica de pedidos. El stock de products es el stock físico disponible: reservar un
// pedido lo descuenta y cancelarlo lo devuelve. Todo cambio de stock va en una
// transacción con UPDATE ... WHERE stock >= cantidad, así dos compras simultáneas no
// pueden llevarse la misma última unidad.

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export class OrderError extends Error {}
// El pedido no está en el estado necesario para esa acción.
class OrderStateError extends OrderError {}

export type CartLine = { productId: string; quantity: number };

// Descuenta el stock de los ítems. Si alguno no alcanza, tira OrderError (y la
// transacción completa se deshace).
async function reserveStock(tx: Tx, items: { productId: string | null; name: string; quantity: number }[]) {
  for (const item of items) {
    if (!item.productId) throw new OrderError(`"${item.name}" ya no está disponible.`);
    const updated = await tx
      .update(products)
      .set({ stock: sql`${products.stock} - ${item.quantity}` })
      .where(and(eq(products.id, item.productId), gte(products.stock, item.quantity)))
      .returning({ id: products.id });
    if (updated.length === 0) {
      throw new OrderError(`No hay stock suficiente de "${item.name}".`);
    }
  }
}

async function releaseStock(tx: Tx, orderId: string) {
  const items = await tx
    .select({ productId: orderItems.productId, quantity: orderItems.quantity })
    .from(orderItems)
    .where(eq(orderItems.orderId, orderId));
  for (const item of items) {
    if (!item.productId) continue; // producto borrado
    await tx
      .update(products)
      .set({ stock: sql`${products.stock} + ${item.quantity}` })
      .where(eq(products.id, item.productId));
  }
}

export async function getOrderItems(orderId: string) {
  return db.select().from(orderItems).where(eq(orderItems.orderId, orderId));
}

// ---------- Crear ----------

function mergeLines(lines: CartLine[]) {
  const quantities = new Map<string, number>();
  for (const line of lines) {
    quantities.set(line.productId, (quantities.get(line.productId) ?? 0) + line.quantity);
  }
  return quantities;
}

// Precios y nombres siempre desde la base (nunca desde el navegador). `allowHidden`:
// en el mostrador se puede vender un producto oculto en la web.
async function priceItems(quantities: Map<string, number>, { allowHidden = false } = {}) {
  const rows = await db
    .select({ id: products.id, name: products.name, price: products.price, cost: products.cost, stock: products.stock, active: products.active })
    .from(products)
    .where(inArray(products.id, [...quantities.keys()]));
  const byId = new Map(rows.map((r) => [r.id, r]));

  return [...quantities].map(([productId, quantity]) => {
    const product = byId.get(productId);
    if (!product || (!product.active && !allowHidden)) throw new OrderError("Uno de los productos ya no está disponible.");
    if (product.stock < quantity) {
      throw new OrderError(
        product.stock === 0
          ? `"${product.name}" se agotó.`
          : `De "${product.name}" quedan ${product.stock} unidades.`,
      );
    }
    return { productId, name: product.name, unitPrice: product.price, unitCost: product.cost, quantity };
  });
}

// Protección contra pedidos falsos que bloquean stock: contactos bloqueados y límite
// de pedidos sin pagar por persona y por IP. Un pago de Mercado Pago que la misma
// persona dejó sin terminar se cancela (lo reemplaza el pedido nuevo).
async function checkCustomerLimits(input: { customerEmail: string; customerPhone: string; customerIp: string | null }) {
  if (await isBlocked(input.customerEmail, input.customerPhone)) {
    throw new OrderError("No pudimos tomar tu pedido por la web. Escribinos por WhatsApp y lo resolvemos.");
  }

  const pending = await db
    .select({
      id: orders.id,
      number: orders.number,
      status: orders.status,
      customerEmail: orders.customerEmail,
      customerPhone: orders.customerPhone,
      customerIp: orders.customerIp,
    })
    .from(orders)
    .where(and(eq(orders.channel, "web"), inArray(orders.status, PENDING_STATUSES), gte(orders.expiresAt, new Date())));

  const email = emailKey(input.customerEmail);
  const phone = phoneKey(input.customerPhone);
  const sameContact = pending.filter((o) => emailKey(o.customerEmail) === email || phoneKey(o.customerPhone) === phone);

  const abandonedMp = sameContact.filter((o) => o.status === "pendiente_mp");
  const blocking = sameContact.filter((o) => o.status !== "pendiente_mp");
  if (blocking.length >= MAX_PENDING_PER_CONTACT) {
    throw new OrderError(
      `Ya tenés un pedido pendiente (#${blocking[0].number}). Para hacer uno nuevo, primero cancelalo desde el link que te mandamos por email, o escribinos por WhatsApp.`,
    );
  }

  const replaced = new Set(abandonedMp.map((o) => o.id));
  const sameIp = input.customerIp
    ? pending.filter((o) => o.customerIp === input.customerIp && !replaced.has(o.id))
    : [];
  if (sameIp.length >= MAX_PENDING_PER_IP) {
    throw new OrderError("Hay muchos pedidos sin pagar desde tu conexión. Probá más tarde o escribinos por WhatsApp.");
  }

  for (const o of abandonedMp) {
    await cancelOrder(o.id, "Se reemplazó por un pedido nuevo.", ["pendiente_mp"], { notify: false });
  }
}

export type WebPaymentMethod = Exclude<PaymentMethod, "tarjeta" | "giftcard">;

export async function createOrder(input: {
  lines: CartLine[];
  // Con gift card, el medio para lo que falte (si el saldo cubre todo, no se usa).
  paymentMethod: WebPaymentMethod;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  customerIp: string | null;
  // expectedDue: lo que el cliente vio que le quedaba por pagar. Si cambió, no se hace.
  giftCard?: { code: string; expectedDue: number } | null;
}) {
  // Juntar líneas repetidas y validar el límite de unidades.
  const quantities = mergeLines(input.lines);
  const totalUnits = [...quantities.values()].reduce((a, b) => a + b, 0);
  if (totalUnits === 0) throw new OrderError("El carrito está vacío.");
  if (totalUnits > MAX_CART_UNITS) {
    throw new OrderError(`Podés llevar hasta ${MAX_CART_UNITS} unidades por pedido.`);
  }

  const items = await priceItems(quantities);
  await checkCustomerLimits(input);

  const subtotal = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  const settings = await getSettings();
  const giftCard = input.giftCard ? await usableGiftCard(input.giftCard.code, input.customerIp) : null;
  const { parts, due, ...totals } = splitWebPayment(subtotal, input.paymentMethod, giftCard?.balance ?? 0, (m) =>
    discountFor(m, settings),
  );
  if (input.giftCard && due !== input.giftCard.expectedDue) {
    throw new OrderError("Cambió el saldo de la gift card o algún precio. Volvé a aplicar la gift card y revisá el total.");
  }
  // La gift card cubre todo: queda pagado en el momento.
  const paidWithGiftCard = giftCard !== null && due === 0;

  // Transferencia y Mercado Pago reservan al instante; efectivo recién cuando el
  // admin confirma.
  const flows: Record<WebPaymentMethod, { status: OrderStatus; reserve: boolean; ttl: number }> = {
    transferencia: { status: "pendiente_pago", reserve: true, ttl: TRANSFER_RESERVATION_MS },
    mercadopago: { status: "pendiente_mp", reserve: true, ttl: MP_RESERVATION_MS },
    efectivo: { status: "pendiente_confirmacion", reserve: false, ttl: CASH_CONFIRMATION_MS },
  };
  const flow = paidWithGiftCard ? { status: "pagado" as const, reserve: true, ttl: null } : flows[input.paymentMethod];

  const order = await db.transaction(async (tx) => {
    if (flow.reserve) await reserveStock(tx, items);

    const [created] = await tx
      .insert(orders)
      .values({
        token: randomBytes(24).toString("base64url"),
        status: flow.status,
        paymentMethod: paidWithGiftCard ? "giftcard" : input.paymentMethod,
        deliveryMethod: "retiro",
        customerName: input.customerName,
        customerEmail: input.customerEmail,
        customerPhone: input.customerPhone,
        ...totals,
        stockReserved: flow.reserve,
        expiresAt: flow.ttl === null ? null : new Date(Date.now() + flow.ttl),
        paidAt: paidWithGiftCard ? new Date() : null,
        customerIp: input.customerIp,
      })
      .returning();
    await tx.insert(orderItems).values(items.map((i) => ({ ...i, orderId: created.id })));
    if (giftCard) {
      await tx.insert(orderPayments).values(parts.map((p) => ({ ...p, orderId: created.id })));
      await spendGiftCard(tx, giftCard.card.code!, totals.giftCardAmount, { orderId: created.id });
    }
    return created;
  });

  if (paidWithGiftCard) {
    await Promise.all([sendPaidOrderEmail(order, items), sendAdminNewOrderEmail(order, items)]);
    return order;
  }
  // Los emails de Mercado Pago salen cuando se acredita (processMercadoPagoPayment).
  if (input.paymentMethod === "mercadopago") return startMercadoPago(order, items);

  await Promise.all([sendOrderCreatedEmail(order, items), sendAdminNewOrderEmail(order, items)]);
  return order;
}

// Crea el link de pago del pedido. Si Mercado Pago falla, el pedido se cancela.
async function startMercadoPago(order: Order, items: { name: string; unitPrice: number; quantity: number }[]) {
  try {
    const preference = await createPreference(order, items);
    const [withLink] = await db
      .update(orders)
      .set({ mpInitPoint: preference.init_point })
      .where(eq(orders.id, order.id))
      .returning();
    return withLink;
  } catch (error) {
    console.error(`[mp] No se pudo crear la preferencia del pedido #${order.number}:`, error);
    await cancelOrder(order.id, "No se pudo iniciar el pago con Mercado Pago.", ["pendiente_mp"], { notify: false });
    throw new OrderError("No pudimos conectar con Mercado Pago. Probá de nuevo o elegí otro medio de pago.");
  }
}

// Compra de una gift card en la web: un pedido "digital" con un solo renglón, sin stock ni
// descuento. Al acreditarse el pago la gift card se activa y el pedido queda entregado.
export async function createGiftCardOrder(input: {
  amount: number;
  paymentMethod: "transferencia" | "mercadopago";
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  customerIp: string | null;
  recipientName: string;
  recipientEmail: string;
  message: string;
  sendAt: Date | null;
}) {
  const { giftCardMin, giftCardMax } = await getSettings();
  if (input.amount < giftCardMin || input.amount > giftCardMax) {
    throw new OrderError(`El monto tiene que ser de entre ${formatPrice(giftCardMin)} y ${formatPrice(giftCardMax)}.`);
  }
  await checkCustomerLimits(input);

  const isMp = input.paymentMethod === "mercadopago";
  const item = { name: "Gift card", unitPrice: input.amount, quantity: 1, isConsumable: true, isGiftCard: true };
  const order = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(orders)
      .values({
        token: randomBytes(24).toString("base64url"),
        status: isMp ? "pendiente_mp" : "pendiente_pago",
        paymentMethod: input.paymentMethod,
        deliveryMethod: "digital",
        customerName: input.customerName,
        customerEmail: input.customerEmail,
        customerPhone: input.customerPhone,
        subtotal: input.amount,
        total: input.amount,
        expiresAt: new Date(Date.now() + (isMp ? MP_RESERVATION_MS : TRANSFER_RESERVATION_MS)),
        customerIp: input.customerIp,
      })
      .returning();
    await tx.insert(orderItems).values({ ...item, orderId: created.id });
    await createGiftCard(tx, {
      amount: input.amount,
      orderId: created.id,
      buyerName: input.customerName,
      buyerEmail: input.customerEmail,
      recipientName: input.recipientName,
      recipientEmail: input.recipientEmail,
      message: input.message,
      sendAt: input.sendAt,
    });
    return created;
  });

  if (isMp) return startMercadoPago(order, [item]);
  await Promise.all([sendOrderCreatedEmail(order, [item]), sendAdminNewOrderEmail(order, [item])]);
  return order;
}

// Se acreditó el pago de una gift card: se activa y no queda nada por entregar.
async function completeGiftCardOrder(tx: Tx, id: string, set: Partial<typeof orders.$inferInsert> = {}) {
  await activateOrderGiftCards(tx, id);
  return update(tx, id, { ...set, status: "entregado", cancelReason: null, expiresAt: null, paidAt: new Date() });
}

// ---------- Cambios de estado ----------

// Bloquea la fila del pedido hasta el fin de la transacción: así el vencimiento
// automático y una acción del admin (o del cliente) no pueden pisarse.
async function lockOrder(tx: Tx, id: string) {
  const [order] = await tx.select().from(orders).where(eq(orders.id, id)).for("update");
  return order ?? null;
}

async function update(tx: Tx, id: string, set: Partial<typeof orders.$inferInsert>) {
  const [updated] = await tx.update(orders).set(set).where(eq(orders.id, id)).returning();
  return updated;
}

export const CANCELLABLE: OrderStatus[] = [
  "pendiente_pago",
  "comprobante_recibido",
  "pendiente_confirmacion",
  "pendiente_mp",
  "confirmado",
  "pagado",
  "listo_para_retirar",
];

// Cancela el pedido (si está en uno de los estados `from`) y devuelve el stock si lo
// tenía reservado, y el saldo de la gift card si se usó una. Devuelve null si no correspondía cancelarlo.
export async function cancelOrder(
  id: string,
  reason: string,
  from: OrderStatus[] = CANCELLABLE,
  { notify = true }: { notify?: boolean } = {},
) {
  const cancelled = await db.transaction(async (tx) => {
    const current = await lockOrder(tx, id);
    if (!current || !from.includes(current.status)) return null;
    if (current.stockReserved) await releaseStock(tx, id);
    if (current.deliveryMethod === "digital") await voidOrderGiftCards(tx, id, reason);
    if (current.giftCardAmount > 0) await returnGiftCardUses(tx, { orderId: id });
    return update(tx, id, { status: "cancelado", cancelReason: reason, expiresAt: null, stockReserved: false });
  });
  if (cancelled && notify) await sendOrderCancelledEmail(cancelled);
  return cancelled;
}

// Efectivo: el cliente escribió por WhatsApp y el admin confirma. Reserva el stock;
// si ya no alcanza, cancela el pedido y le avisa al cliente.
export async function confirmCashOrder(id: string): Promise<{ order: Order } | { error: string }> {
  try {
    const order = await db.transaction(async (tx) => {
      const current = await lockOrder(tx, id);
      if (!current || current.status !== "pendiente_confirmacion") {
        throw new OrderStateError("El pedido ya no está esperando confirmación.");
      }
      await reserveStock(tx, await tx.select().from(orderItems).where(eq(orderItems.orderId, id)));
      return update(tx, id, { status: "confirmado", stockReserved: true, expiresAt: null });
    });
    await sendCashConfirmedEmail(order);
    return { order };
  } catch (error) {
    if (!(error instanceof OrderError)) throw error;
    if (error instanceof OrderStateError) return { error: error.message };
    await cancelOrder(
      id,
      `Lo sentimos, no pudimos reservar tu pedido: ${error.message} Escribinos y vemos alternativas.`,
      ["pendiente_confirmacion"],
    );
    return { error: `${error.message} El pedido se canceló y se le avisó al cliente por email.` };
  }
}

// Transferencia: el admin revisó el comprobante (o le llegó por otro medio).
export async function markPaid(id: string) {
  const order = await db.transaction(async (tx) => {
    const current = await lockOrder(tx, id);
    if (!current || !["pendiente_pago", "comprobante_recibido"].includes(current.status)) return null;
    if (current.deliveryMethod === "digital") return completeGiftCardOrder(tx, id);
    return update(tx, id, { status: "pagado", expiresAt: null, paidAt: new Date() });
  });
  if (order) await (order.deliveryMethod === "digital" ? sendGiftCardPurchaseEmails(order) : sendPaymentConfirmedEmail(order));
  return order;
}

export async function markReady(id: string) {
  const order = await db.transaction(async (tx) => {
    const current = await lockOrder(tx, id);
    if (!current || !["pagado", "confirmado"].includes(current.status)) return null;
    return update(tx, id, { status: "listo_para_retirar" });
  });
  if (order) await sendReadyForPickupEmail(order);
  return order;
}

export async function markDelivered(id: string) {
  return db.transaction(async (tx) => {
    const current = await lockOrder(tx, id);
    if (!current || !["pagado", "confirmado", "listo_para_retirar"].includes(current.status)) return null;
    // En efectivo se cobra al entregar (la plata entra a la caja en ese momento).
    return update(tx, id, { status: "entregado", stockReserved: false, paidAt: current.paidAt ?? new Date() });
  });
}

// El cliente cancela su pedido sin pagar desde el link (por ejemplo, para cambiar el
// medio de pago). El token del link es la autorización.
export async function cancelByCustomer(token: string) {
  const [order] = await db.select({ id: orders.id }).from(orders).where(eq(orders.token, token)).limit(1);
  if (!order) return null;
  return cancelOrder(order.id, "Cancelaste el pedido.", PENDING_STATUSES);
}

// ---------- Mostrador ----------

// Tope del precio final cargado a mano (para frenar un cero de más).
const MAX_FINAL_TOTAL_FACTOR = 2;

// Consumibles (bebidas, café...): precio y costo desde la base, sin stock.
async function priceConsumables(lines: { consumableId: string; quantity: number }[]) {
  const quantities = new Map<string, number>();
  for (const l of lines) quantities.set(l.consumableId, (quantities.get(l.consumableId) ?? 0) + l.quantity);
  if (quantities.size === 0) return [];
  const rows = await db.select().from(consumables).where(inArray(consumables.id, [...quantities.keys()]));
  const byId = new Map(rows.map((r) => [r.id, r]));
  return [...quantities].map(([consumableId, quantity]) => {
    const c = byId.get(consumableId);
    if (!c) throw new OrderError("Uno de los consumibles ya no existe.");
    return {
      productId: null,
      consumableId,
      isConsumable: true,
      name: c.name,
      unitPrice: c.price,
      unitCost: c.cost,
      quantity,
    };
  });
}

export type CounterGiftCard = {
  amount: number;
  buyerName: string;
  recipientName: string;
  recipientEmail: string;
  message: string;
};

// Venta en el local: descuenta el stock y queda registrada como entregada. Se puede
// pagar con varios medios (ver splitPayment): cada parte lleva el descuento de su medio,
// solo sobre los productos (los consumibles no llevan). `finalTotal`: precio final
// cargado a mano (redondeo, precio a un amigo); la diferencia con lo calculado queda
// como ajuste y se suma a la última parte. `atCost`: un socio se lleva los productos al
// precio de adquisición, sin descuento por medio de pago (los consumibles no cambian).
// `giftCards`: gift cards que se venden, sin descuento; quedan activas en el momento.
// `giftCardCode`: la gift card con que se paga, si uno de los medios es ese.
export async function createCounterSale(input: {
  lines: CartLine[];
  consumableLines?: { consumableId: string; quantity: number }[];
  payments: PaymentPartInput[];
  customerName: string | null;
  finalTotal?: number | null;
  atCost?: boolean;
  giftCards?: CounterGiftCard[];
  giftCardCode?: string;
}) {
  const quantities = mergeLines(input.lines);
  const extras = await priceConsumables(input.consumableLines ?? []);
  const newCards = input.giftCards ?? [];
  if (quantities.size === 0 && extras.length === 0 && newCards.length === 0) throw new OrderError("Agregá al menos un producto.");
  const priced = quantities.size > 0 ? await priceItems(quantities, { allowHidden: true }) : [];
  const items = input.atCost
    ? priced.map((i) => {
        if (i.unitCost === null) throw new OrderError(`"${i.name}" no tiene el costo cargado: no se puede dejar al costo.`);
        return { ...i, unitPrice: i.unitCost };
      })
    : priced;

  const productsSubtotal = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  const settings = await getSettings();
  for (const card of newCards) {
    if (card.amount < settings.giftCardMin || card.amount > settings.giftCardMax) {
      throw new OrderError(`La gift card tiene que ser de entre ${formatPrice(settings.giftCardMin)} y ${formatPrice(settings.giftCardMax)}.`);
    }
  }
  if (newCards.length > 0) {
    if (input.payments.some((p) => p.method === "giftcard")) throw new OrderError("No se puede comprar una gift card con otra.");
    // Se paga lo mismo que vale.
    if (input.finalTotal != null) throw new OrderError("Con una gift card en la venta no se puede cambiar el precio final.");
  }
  // Lo que no lleva descuento: consumibles y gift cards.
  const extrasSubtotal =
    extras.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0) + newCards.reduce((sum, c) => sum + c.amount, 0);
  const percentFor = (m: CounterPaymentMethod) => (items.length > 0 && !input.atCost ? discountFor(m, settings) : 0);
  const base = splitPayment(productsSubtotal, extrasSubtotal, input.payments, percentFor);
  if ("error" in base) throw new OrderError(base.error);
  const computed = base.computed;
  const finalTotal = input.finalTotal ?? computed;
  if (finalTotal < 0 || finalTotal > MAX_FINAL_TOTAL_FACTOR * Math.max(computed, 1)) {
    throw new OrderError(`El precio final no puede ser negativo ni más de ${MAX_FINAL_TOTAL_FACTOR} veces lo calculado.`);
  }
  const split = splitPayment(productsSubtotal, extrasSubtotal, input.payments, percentFor, finalTotal - computed);
  if ("error" in split) throw new OrderError(split.error);

  // El medio "principal" del pedido (listados viejos, filtros): el de la parte más grande.
  const main = split.parts.reduce((a, b) => (b.amount > a.amount ? b : a));
  const totals = {
    subtotal: productsSubtotal + extrasSubtotal,
    // Con un solo medio, su %; con varios, el % efectivo sobre los productos (referencia:
    // el detalle muestra cada parte).
    discountPercent:
      split.parts.length === 1
        ? split.parts[0].discountPercent
        : productsSubtotal > 0
          ? Math.round((100 * split.discountAmount) / productsSubtotal)
          : 0,
    discountAmount: split.discountAmount,
    shippingCost: 0,
    adjustment: finalTotal - computed,
    total: finalTotal,
    giftCardAmount: split.parts.find((p) => p.method === "giftcard")?.amount ?? 0,
  };

  return db.transaction(async (tx) => {
    await reserveStock(tx, items);
    const [created] = await tx
      .insert(orders)
      .values({
        token: randomBytes(24).toString("base64url"),
        channel: "mostrador",
        status: "entregado",
        paidAt: new Date(),
        paymentMethod: main.method,
        deliveryMethod: "retiro",
        customerName: input.customerName || "Mostrador",
        customerEmail: "",
        customerPhone: "",
        ...totals,
        stockReserved: false,
        expiresAt: null,
      })
      .returning();
    const cardItems = newCards.map((c) => ({ name: "Gift card", unitPrice: c.amount, quantity: 1, isConsumable: true, isGiftCard: true }));
    await tx.insert(orderItems).values([...items, ...extras, ...cardItems].map((i) => ({ ...i, orderId: created.id })));
    await tx.insert(orderPayments).values(split.parts.map((p) => ({ ...p, orderId: created.id })));

    const giftPart = split.parts.find((p) => p.method === "giftcard");
    if (giftPart && giftPart.amount > 0) {
      await spendGiftCard(tx, input.giftCardCode ?? "", giftPart.amount, { orderId: created.id });
    }
    const giftCards = [];
    for (const card of newCards) {
      const pending = await createGiftCard(tx, { ...card, orderId: created.id });
      giftCards.push(await activateGiftCard(tx, pending.id));
    }
    return { order: created, giftCards };
  });
}

// Anula una venta del mostrador (se cargó mal o hubo devolución): vuelve el stock y el saldo
// de la gift card con que se pagó, y se anulan las que se vendieron (GiftCardError si alguna
// ya se usó). También la compra web de una gift card ya pagada: la plata se devuelve aparte
// y al cliente le llega el motivo.
export async function voidSale(id: string, reason: string) {
  const voided = await db.transaction(async (tx) => {
    const current = await lockOrder(tx, id);
    if (!current || current.status !== "entregado") return null;
    if (current.channel !== "mostrador" && current.deliveryMethod !== "digital") return null;
    await voidOrderGiftCards(tx, id, reason);
    await returnGiftCardUses(tx, { orderId: id });
    await releaseStock(tx, id);
    return update(tx, id, { status: "cancelado", cancelReason: reason });
  });
  if (voided?.channel === "web") await sendOrderCancelledEmail(voided);
  return voided;
}

// El cliente sube el comprobante desde el link de su pedido. Devuelve la ruta del
// comprobante anterior (si lo reemplazó) para borrarlo del storage.
export async function attachReceipt(token: string, path: string) {
  return db.transaction(async (tx) => {
    const [current] = await tx.select().from(orders).where(eq(orders.token, token)).for("update");
    if (!current) throw new OrderError("No encontramos el pedido.");
    if (current.status === "pendiente_pago" && current.expiresAt && current.expiresAt < new Date()) {
      throw new OrderError("El plazo para subir el comprobante ya venció.");
    }
    if (!["pendiente_pago", "comprobante_recibido"].includes(current.status)) {
      throw new OrderError("Este pedido ya no está esperando un comprobante.");
    }
    const order = await update(tx, current.id, {
      status: "comprobante_recibido",
      receiptPath: path,
      receiptUploadedAt: new Date(),
      // Con comprobante subido, el pedido ya no vence.
      expiresAt: null,
    });
    return { order, previousPath: current.receiptPath };
  });
}

// ---------- Tareas automáticas (las dispara /api/cron/orders) ----------

export async function processScheduledOrderTasks() {
  const now = new Date();

  // 1. Transferencias sin comprobante pasadas las 2 hs.
  const expiredTransfers = await db
    .select({ id: orders.id, deliveryMethod: orders.deliveryMethod })
    .from(orders)
    .where(and(eq(orders.status, "pendiente_pago"), lt(orders.expiresAt, now)));
  for (const { id, deliveryMethod } of expiredTransfers) {
    await cancelOrder(
      id,
      `Venció el plazo de 2 horas para subir el comprobante de transferencia${deliveryMethod === "digital" ? "." : ", así que liberamos la reserva."}`,
      ["pendiente_pago"],
    );
  }

  // 2. Pedidos en efectivo sin confirmar por WhatsApp en 48 hs.
  const expiredCash = await db
    .select({ id: orders.id })
    .from(orders)
    .where(and(eq(orders.status, "pendiente_confirmacion"), lt(orders.expiresAt, now)));
  for (const { id } of expiredCash) {
    await cancelOrder(id, "No recibimos tu confirmación por WhatsApp dentro de las 48 horas.", [
      "pendiente_confirmacion",
    ]);
  }

  // 3. Mercado Pago sin pagar a los 30 minutos (el link de pago ya venció).
  const expiredMp = await db
    .select({ id: orders.id })
    .from(orders)
    .where(and(eq(orders.status, "pendiente_mp"), lt(orders.expiresAt, now)));
  for (const { id } of expiredMp) {
    await cancelOrder(id, "No se completó el pago en Mercado Pago dentro de los 30 minutos.", ["pendiente_mp"]);
  }

  // 4. Recordatorio de comprobante a la hora (se marca antes de enviar: nunca dos veces).
  const toRemind = await db
    .update(orders)
    .set({ reminderSentAt: now })
    .where(
      and(
        eq(orders.status, "pendiente_pago"),
        isNull(orders.reminderSentAt),
        lt(orders.createdAt, new Date(now.getTime() - TRANSFER_REMINDER_AFTER_MS)),
        gte(orders.expiresAt, now),
      ),
    )
    .returning();
  for (const order of toRemind) await sendTransferReminderEmail(order);

  return {
    expiredTransfers: expiredTransfers.length,
    expiredCash: expiredCash.length,
    expiredMp: expiredMp.length,
    reminders: toRemind.length,
  };
}

// ---------- Mercado Pago ----------

// Procesa un pago informado por Mercado Pago (webhook o vuelta del cliente). Siempre
// consulta el pago a la API: nunca confía en lo que viene en la notificación o la URL.
// Es idempotente: procesar el mismo pago dos veces no cambia nada.
export async function processMercadoPagoPayment(paymentId: string) {
  const payment = await getPayment(paymentId);
  const orderId = payment.external_reference;
  if (!orderId || !/^[0-9a-f-]{36}$/.test(orderId)) return { handled: false as const, reason: "sin pedido" };

  type Outcome = "paid" | "late_paid" | "refund" | "waiting" | "noop";

  const result = await db.transaction(async (tx) => {
    const current = await lockOrder(tx, orderId);
    if (!current || current.paymentMethod !== "mercadopago") return null;

    const info = { mpPaymentId: String(payment.id), mpPaymentStatus: payment.status };
    const amountOk = payment.currency_id === "ARS" && Math.round(payment.transaction_amount) === amountDue(current);

    if (payment.status === "approved") {
      if (!amountOk) {
        console.error(`[mp] Monto distinto en pedido #${current.number}: pagó ${payment.transaction_amount}, esperado ${amountDue(current)}`);
        return { order: await update(tx, orderId, info), outcome: "noop" as Outcome };
      }
      const digital = current.deliveryMethod === "digital";
      if (current.status === "pendiente_mp") {
        if (digital) return { order: await completeGiftCardOrder(tx, orderId, info), outcome: "paid" as Outcome };
        const order = await update(tx, orderId, { ...info, status: "pagado", expiresAt: null, paidAt: new Date() });
        return { order, outcome: "paid" as Outcome };
      }
      // Pagó después de que venciera la reserva: si todavía hay stock (y saldo en la gift
      // card, si usó una), se reserva de nuevo; si no, se devuelve el pago.
      if (current.status === "cancelado" && current.mpPaymentId !== String(payment.id)) {
        if (digital) return { order: await completeGiftCardOrder(tx, orderId, info), outcome: "late_paid" as Outcome };
        try {
          await tx.transaction(async (inner) => {
            await reserveStock(inner, await inner.select().from(orderItems).where(eq(orderItems.orderId, orderId)));
            if (current.giftCardAmount > 0) await spendOrderGiftCardAgain(inner, orderId, current.giftCardAmount);
          });
          const order = await update(tx, orderId, {
            ...info,
            status: "pagado",
            stockReserved: true,
            cancelReason: null,
            expiresAt: null,
            paidAt: new Date(),
          });
          return { order, outcome: "late_paid" as Outcome };
        } catch (error) {
          if (!(error instanceof OrderError || error instanceof GiftCardError)) throw error;
          return { order: await update(tx, orderId, info), outcome: "refund" as Outcome };
        }
      }
      return { order: current, outcome: "noop" as Outcome };
    }

    if ((payment.status === "in_process" || payment.status === "pending") && current.status === "pendiente_mp") {
      // Pago en revisión: no vencer la reserva mientras Mercado Pago decide.
      return { order: await update(tx, orderId, { ...info, expiresAt: null }), outcome: "waiting" as Outcome };
    }

    // Mercado Pago devolvió la plata de una gift card (devolución o contracargo): se anula.
    // Si ya se usó una parte no se puede: queda para resolver a mano.
    if (
      (payment.status === "refunded" || payment.status === "charged_back") &&
      current.deliveryMethod === "digital" &&
      current.status === "entregado" &&
      current.mpPaymentId === String(payment.id)
    ) {
      const reason = "Mercado Pago devolvió el pago.";
      try {
        await tx.transaction((inner) => voidOrderGiftCards(inner, orderId, reason));
        return { order: await update(tx, orderId, { ...info, status: "cancelado", cancelReason: reason }), outcome: "noop" as Outcome };
      } catch (error) {
        if (!(error instanceof GiftCardError)) throw error;
        console.error(`[mp] Pago devuelto de una gift card ya usada, pedido #${current.number}`);
      }
    }

    // Rechazado / cancelado: se registra; el cliente puede reintentar hasta que venza.
    return { order: await update(tx, orderId, info), outcome: "noop" as Outcome };
  });

  if (!result) return { handled: false as const, reason: "pedido no encontrado" };
  const { order, outcome } = result;

  if (outcome === "paid" || outcome === "late_paid") {
    const items = await getOrderItems(order.id);
    await Promise.all([
      order.deliveryMethod === "digital" ? sendGiftCardPurchaseEmails(order) : sendPaidOrderEmail(order, items),
      sendAdminNewOrderEmail(order, items),
    ]);
  }
  if (outcome === "refund") {
    try {
      await refundPayment(String(payment.id));
      await sendMpRefundedEmail(order);
    } catch (error) {
      // El pedido ya quedó registrado con este pago: no se reintenta solo. Avisar al
      // admin para que haga la devolución a mano desde Mercado Pago.
      console.error(`[mp] Falló la devolución del pago ${payment.id} (pedido #${order.number}):`, error);
      await sendAdminRefundFailedEmail(order, String(payment.id));
    }
  }
  return { handled: true as const, outcome, status: order.status };
}
