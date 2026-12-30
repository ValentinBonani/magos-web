import type { CounterPaymentMethod, OrderStatus, PaymentMethod } from "@/db/schema";

// Reglas de negocio de los pedidos (ver docs/requerimientos.md).

// Máximo de unidades por carrito (sumando todos los productos).
export const MAX_CART_UNITS = 6;

// Transferencia: el stock queda reservado 2 hs esperando el comprobante.
export const TRANSFER_RESERVATION_MS = 2 * 60 * 60 * 1000;
// Recordatorio de comprobante a la hora.
export const TRANSFER_REMINDER_AFTER_MS = 60 * 60 * 1000;
// Efectivo: si el cliente no escribe por WhatsApp, se cancela a las 48 hs.
export const CASH_CONFIRMATION_MS = 48 * 60 * 60 * 1000;
// Mercado Pago: stock reservado (y link de pago válido) mientras el cliente paga.
export const MP_RESERVATION_MS = 30 * 60 * 1000;

// Pedidos sin pagar que puede tener abiertos una misma persona (por email o teléfono)
// y una misma conexión (IP). La IP admite más porque en los celulares muchas personas
// comparten la misma.
export const PENDING_STATUSES: OrderStatus[] = ["pendiente_pago", "pendiente_confirmacion", "pendiente_mp"];
export const MAX_PENDING_PER_CONTACT = 1;
export const MAX_PENDING_PER_IP = 3;

export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  transferencia: "Transferencia bancaria",
  efectivo: "Efectivo (al retirar)",
  mercadopago: "Mercado Pago",
  tarjeta: "Tarjeta (posnet)",
  giftcard: "Gift card",
};

// En el mostrador "efectivo" no es "al retirar".
export const COUNTER_PAYMENT_LABELS: Record<PaymentMethod, string> = {
  ...PAYMENT_LABELS,
  efectivo: "Efectivo",
  transferencia: "Transferencia",
  tarjeta: "Tarjeta",
};

export const STATUS_LABELS: Record<OrderStatus, string> = {
  pendiente_pago: "Esperando comprobante",
  comprobante_recibido: "Comprobante recibido",
  pendiente_confirmacion: "Esperando confirmación por WhatsApp",
  pendiente_mp: "Esperando pago en Mercado Pago",
  confirmado: "Confirmado (paga al retirar)",
  pagado: "Pagado",
  listo_para_retirar: "Listo para retirar",
  entregado: "Entregado",
  cancelado: "Cancelado",
};

// Estados en los que el admin tiene que hacer algo.
export const NEEDS_ATTENTION: OrderStatus[] = [
  "comprobante_recibido",
  "pendiente_confirmacion",
  "confirmado",
  "pagado",
];

export function computeTotals(subtotal: number, discountPercent: number, shippingCost = 0) {
  const discountAmount = Math.round((subtotal * discountPercent) / 100);
  return { subtotal, discountPercent, discountAmount, shippingCost, total: subtotal - discountAmount + shippingCost };
}

// Lo que se cobra en plata: el total menos lo pagado con gift card.
export function amountDue(order: { total: number; giftCardAmount: number }) {
  return order.total - order.giftCardAmount;
}

// ---------- Pago con varios medios ----------

export type PaymentPartInput<M extends PaymentMethod = CounterPaymentMethod> = { method: M; amount: number | null };
export type PaymentPart<M extends PaymentMethod = CounterPaymentMethod> = { method: M; amount: number; discountPercent: number; discountAmount: number };

// Reparte una venta del mostrador entre medios de pago. Todas las partes menos la última
// traen lo que se paga con ese medio; la última paga "el resto". Cada parte lleva el
// descuento de su medio, aplicado solo a la porción de productos (los consumibles no
// llevan): con productos P y consumibles E, el descuento efectivo de un medio con p% es
// p% × P / (P + E). Cada parte cubre un monto de lista (lo pagado + su descuento); el
// resto de la lista lo paga la última parte, con el suyo. `adjustment` (precio final
// cargado a mano) se suma a la última parte. Devuelve un error en texto si no cierra.
export function splitPayment<M extends PaymentMethod>(
  productsSubtotal: number,
  extrasSubtotal: number,
  parts: PaymentPartInput<M>[],
  percentFor: (method: M) => number,
  adjustment = 0,
): { parts: PaymentPart<M>[]; discountAmount: number; computed: number; total: number } | { error: string } {
  if (parts.length === 0) return { error: "Elegí el medio de pago." };
  if (new Set(parts.map((p) => p.method)).size !== parts.length) return { error: "Hay un medio de pago repetido." };
  const list = productsSubtotal + extrasSubtotal;
  const share = list > 0 ? productsSubtotal / list : 0;

  const result: PaymentPart<M>[] = [];
  let covered = 0;
  for (const part of parts.slice(0, -1)) {
    if (part.amount === null || !Number.isInteger(part.amount) || part.amount <= 0) {
      return { error: `Poné cuánto se paga con ${COUNTER_PAYMENT_LABELS[part.method].toLowerCase()}.` };
    }
    const percent = percentFor(part.method);
    const rate = (percent / 100) * share;
    const discountAmount = Math.round((part.amount * rate) / (1 - rate));
    covered += part.amount + discountAmount;
    result.push({ method: part.method, amount: part.amount, discountPercent: percent, discountAmount });
  }
  const rest = list - covered;
  if (rest < 0) return { error: "Lo cargado en los primeros medios supera el total." };

  const last = parts.at(-1)!;
  const percent = percentFor(last.method);
  const discountAmount = Math.round(rest * (percent / 100) * share);
  result.push({ method: last.method, amount: rest - discountAmount, discountPercent: percent, discountAmount });

  const totalDiscount = result.reduce((s, p) => s + p.discountAmount, 0);
  const computed = list - totalDiscount;
  result[result.length - 1].amount += adjustment;
  if (result[result.length - 1].amount < 0) {
    return { error: "Con ese precio final, lo cargado en los primeros medios supera lo que hay que cobrar." };
  }
  // Una parte en $0 al final (los primeros medios cubrieron todo): no se guarda.
  const kept = result.length > 1 && result.at(-1)!.amount === 0 && result.at(-1)!.discountAmount === 0 ? result.slice(0, -1) : result;
  return { parts: kept, discountAmount: totalDiscount, computed, total: computed + adjustment };
}

// Pedido web con gift card: cubre todo si el saldo alcanza; si no, se usa entera y el resto
// se paga con el otro medio. Cada parte lleva su descuento.
export function splitWebPayment(
  subtotal: number,
  method: PaymentMethod,
  giftBalance: number,
  percentFor: (method: PaymentMethod) => number,
) {
  const split = (parts: PaymentPartInput<PaymentMethod>[]) => {
    const r = splitPayment(subtotal, 0, parts, percentFor);
    return "error" in r ? null : r;
  };
  const single = (m: PaymentMethod) => split([{ method: m, amount: null }])!;
  let result = single(method);
  if (giftBalance > 0) {
    const all = single("giftcard");
    result =
      all.total <= giftBalance
        ? all
        : (split([
            { method: "giftcard", amount: giftBalance },
            { method, amount: null },
          ]) ?? {
            // Por el redondeo, el saldo y su descuento pasan el total por un peso: cubre todo.
            parts: [
              {
                method: "giftcard",
                amount: giftBalance,
                discountPercent: percentFor("giftcard"),
                discountAmount: subtotal - giftBalance,
              },
            ],
            discountAmount: subtotal - giftBalance,
            computed: giftBalance,
            total: giftBalance,
          });
  }
  const giftCardAmount = result.parts.find((p) => p.method === "giftcard")?.amount ?? 0;
  return {
    parts: result.parts,
    subtotal,
    discountAmount: result.discountAmount,
    // Con varios medios, el % efectivo (referencia: el detalle está en cada parte).
    discountPercent:
      result.parts.length === 1 ? result.parts[0].discountPercent : Math.round((100 * result.discountAmount) / Math.max(subtotal, 1)),
    total: result.total,
    giftCardAmount,
    due: result.total - giftCardAmount,
  };
}

const dateTimeFormatter = new Intl.DateTimeFormat("es-AR", {
  timeZone: "America/Argentina/Buenos_Aires",
  day: "numeric",
  month: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

// "17/10, 15:30" en horario de Argentina.
export function formatDateTime(date: Date) {
  return dateTimeFormatter.format(date);
}
