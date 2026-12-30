import { asc, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { orderPayments, orders } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { formatPrice } from "@/lib/format";
import { formatGiftCardCode } from "@/lib/gift-card-code";
import { giftCardsOfOrder } from "@/lib/gift-cards";
import { isBlocked } from "@/lib/contacts";
import { COUNTER_PAYMENT_LABELS, formatDateTime, PAYMENT_LABELS } from "@/lib/order-rules";
import { CANCELLABLE, getOrderItems } from "@/lib/orders";
import { createAdminClient } from "@/lib/supabase/admin";
import { StatusBadge } from "../status-badge";
import { InvoiceNumber } from "./invoice-number";
import { OrderActions } from "./order-actions";

// "11 4041-4118" -> "5491140414118" (formato wa.me para celulares argentinos).
function whatsappForPhone(phone: string) {
  let digits = phone.replace(/\D/g, "").replace(/^0/, "");
  if (digits.startsWith("54")) digits = digits.slice(2);
  if (digits.startsWith("9")) digits = digits.slice(1);
  return `https://wa.me/549${digits}`;
}

export default async function OrderDetailPage({ params }: PageProps<"/admin/pedidos/[id]">) {
  await requireAdmin();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const [order] = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
  if (!order) notFound();
  const isCounterSale = order.channel === "mostrador";
  const [items, blocked, payments, giftCards] = await Promise.all([
    getOrderItems(order.id),
    isCounterSale ? false : isBlocked(order.customerEmail, order.customerPhone),
    db.select().from(orderPayments).where(eq(orderPayments.orderId, order.id)).orderBy(asc(orderPayments.method)),
    giftCardsOfOrder(order.id),
  ]);
  // Pagada con varios medios (mostrador, o web con gift card): cada parte con su descuento.
  const splitPayments = payments.length > 1 ? payments : null;
  const paymentLabels = isCounterSale ? COUNTER_PAYMENT_LABELS : PAYMENT_LABELS;

  // Link temporal (10 min) al comprobante, que está en un bucket privado.
  let receiptUrl: string | null = null;
  if (order.receiptPath) {
    const { data } = await createAdminClient()
      .storage.from("receipts")
      .createSignedUrl(order.receiptPath, 600);
    receiptUrl = data?.signedUrl ?? null;
  }
  const receiptIsPdf = order.receiptPath?.endsWith(".pdf");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/admin/pedidos" className="text-sm text-muted-foreground hover:underline">
          ← Pedidos
        </Link>
        <h1 className="text-2xl font-semibold">
          {isCounterSale ? "Venta en mostrador" : "Pedido"} #{order.number}
        </h1>
        <StatusBadge status={order.status} channel={order.channel} />
        {blocked && (
          <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">
            Cliente bloqueado
          </span>
        )}
      </div>

      <div className="grid gap-6 md:grid-cols-[1fr_18rem]">
        <div className="space-y-6">
          <section className="space-y-2 rounded-xl border p-4 text-sm">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-semibold">Cliente</h2>
              {!isCounterSale && (
                <Link
                  href={`/admin/clientes/ficha?email=${encodeURIComponent(order.customerEmail)}`}
                  className="text-xs text-primary hover:underline"
                >
                  Ver todos sus pedidos →
                </Link>
              )}
            </div>
            <p className="text-base">{order.customerName}</p>
            {order.customerEmail && (
              <p>
                <a href={`mailto:${order.customerEmail}`} className="text-primary hover:underline">
                  {order.customerEmail}
                </a>
              </p>
            )}
            {order.customerPhone && (
              <p>
                {order.customerPhone} ·{" "}
                <a href={whatsappForPhone(order.customerPhone)} target="_blank" rel="noopener" className="text-primary hover:underline">
                  Abrir WhatsApp
                </a>
              </p>
            )}
          </section>

          <section className="space-y-3 rounded-xl border p-4 text-sm">
            <h2 className="font-semibold">Productos</h2>
            <ul className="space-y-1">
              {items.map((i) => (
                <li key={i.id} className="flex justify-between gap-2">
                  <span>
                    {i.quantity} × {i.productId ? <Link href={`/admin/productos/${i.productId}`} className="hover:underline">{i.name}</Link> : i.name}
                    {isCounterSale && !i.isConsumable && i.unitPrice === i.unitCost && (
                      <span className="ml-2 text-xs text-muted-foreground">(al costo)</span>
                    )}
                  </span>
                  <span>{formatPrice(i.unitPrice * i.quantity)}</span>
                </li>
              ))}
            </ul>
            <div className="space-y-1 border-t pt-2">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{formatPrice(order.subtotal)}</span>
              </div>
              {splitPayments
                ? splitPayments
                    .filter((p) => p.discountAmount > 0)
                    .map((p) => (
                      <div key={p.id} className="flex justify-between text-muted-foreground">
                        <span>
                          Descuento {COUNTER_PAYMENT_LABELS[p.method].toLowerCase()} {p.discountPercent}%
                        </span>
                        <span>− {formatPrice(p.discountAmount)}</span>
                      </div>
                    ))
                : order.discountAmount > 0 && (
                    <div className="flex justify-between text-muted-foreground">
                      <span>Descuento {order.discountPercent}%</span>
                      <span>− {formatPrice(order.discountAmount)}</span>
                    </div>
                  )}
              {order.adjustment !== 0 && (
                <div className="flex justify-between text-muted-foreground">
                  <span>Ajuste del precio final (cargado a mano)</span>
                  <span>
                    {order.adjustment < 0 ? "−" : "+"} {formatPrice(Math.abs(order.adjustment))}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-base font-semibold">
                <span>Total</span>
                <span>{formatPrice(order.total)}</span>
              </div>
            </div>
          </section>

          {giftCards.sold.length + giftCards.used.length > 0 && (
            <section className="space-y-2 rounded-xl border p-4 text-sm">
              <h2 className="font-semibold">Gift cards</h2>
              <ul className="space-y-1">
                {[
                  ...giftCards.sold.map((c) => ({ ...c, label: `Vendida · ${formatPrice(c.amount)}` })),
                  ...giftCards.used.map((c) => ({ ...c, label: "Usada para pagar" })),
                ].map((c) => (
                  <li key={c.id} className="flex justify-between gap-2">
                    <Link href={`/admin/gift-cards/${c.id}`} className="font-mono text-primary hover:underline">
                      {c.code ? formatGiftCardCode(c.code) : "Sin código"}
                    </Link>
                    <span className="text-muted-foreground">{c.label}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {order.paymentMethod === "transferencia" && (
            <section className="space-y-3 rounded-xl border p-4 text-sm">
              <h2 className="font-semibold">Comprobante</h2>
              {receiptUrl ? (
                <>
                  <p className="text-muted-foreground">Subido el {formatDateTime(order.receiptUploadedAt!)}</p>
                  {receiptIsPdf ? (
                    <a href={receiptUrl} target="_blank" rel="noopener" className="text-primary hover:underline">
                      Abrir PDF del comprobante
                    </a>
                  ) : (
                    <a href={receiptUrl} target="_blank" rel="noopener">
                      {/* eslint-disable-next-line @next/next/no-img-element -- link firmado temporal, no pasa por next/image */}
                      <img src={receiptUrl} alt="Comprobante" className="max-h-[32rem] rounded-lg border" />
                    </a>
                  )}
                </>
              ) : (
                <p className="text-muted-foreground">Todavía no subió el comprobante.</p>
              )}
            </section>
          )}
        </div>

        <aside className="h-fit space-y-4 rounded-xl border p-4 text-sm">
          <dl className="space-y-2">
            <div>
              <dt className="text-muted-foreground">Fecha</dt>
              <dd>{formatDateTime(order.createdAt)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">N° de factura</dt>
              <dd>
                <InvoiceNumber key={order.invoiceNumber ?? ""} id={order.id} value={order.invoiceNumber} />
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Pago</dt>
              {splitPayments ? (
                <dd>
                  {splitPayments.map((p) => (
                    <p key={p.id}>
                      {COUNTER_PAYMENT_LABELS[p.method]} {formatPrice(p.amount)}
                    </p>
                  ))}
                </dd>
              ) : (
                <dd>{paymentLabels[order.paymentMethod]}</dd>
              )}
            </div>
            <div>
              <dt className="text-muted-foreground">{isCounterSale ? "Canal" : "Entrega"}</dt>
              <dd>{isCounterSale ? "Mostrador del local" : order.deliveryMethod === "digital" ? "Gift card por email" : "Retiro en el local"}</dd>
            </div>
            {order.deliveryMethod !== "digital" && (
              <div>
                <dt className="text-muted-foreground">Stock</dt>
                <dd>{order.stockReserved ? "Reservado" : order.status === "entregado" ? "Vendido" : "Sin reservar"}</dd>
              </div>
            )}
            {order.expiresAt && (
              <div>
                <dt className="text-muted-foreground">Vence</dt>
                <dd>{formatDateTime(order.expiresAt)}</dd>
              </div>
            )}
            {order.mpPaymentId && (
              <div>
                <dt className="text-muted-foreground">Pago en Mercado Pago</dt>
                <dd>
                  N° {order.mpPaymentId} · {order.mpPaymentStatus}
                </dd>
              </div>
            )}
            {order.cancelReason && (
              <div>
                <dt className="text-muted-foreground">{isCounterSale ? "Motivo de la anulación" : "Motivo de cancelación"}</dt>
                <dd>{order.cancelReason}</dd>
              </div>
            )}
          </dl>
          <OrderActions
            id={order.id}
            channel={order.channel}
            status={order.status}
            paymentMethod={order.paymentMethod}
            digital={order.deliveryMethod === "digital"}
            cancellable={CANCELLABLE.includes(order.status)}
            blocked={blocked}
          />
        </aside>
      </div>
    </div>
  );
}
