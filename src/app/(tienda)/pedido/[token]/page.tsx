import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import { db } from "@/db";
import { orders, type GiftCard, type Order } from "@/db/schema";
import { formatPrice } from "@/lib/format";
import { giftCardUrl } from "@/lib/gift-card-emails";
import { giftCardsOfOrder } from "@/lib/gift-cards";
import { amountDue, formatDateTime, PAYMENT_LABELS, PENDING_STATUSES, STATUS_LABELS } from "@/lib/order-rules";
import { getOrderItems, processMercadoPagoPayment } from "@/lib/orders";
import { SITE, whatsappUrl } from "@/lib/site";
import { cn } from "@/lib/utils";
import { CancelOrder } from "./cancel-order";
import { ReceiptUpload } from "./receipt-upload";

export const metadata: Metadata = {
  title: "Tu pedido — Magos del Sur",
  // Página privada (link con token): que no la indexen los buscadores.
  robots: { index: false, follow: false },
};

function Box({ tone = "default", children }: { tone?: "default" | "warning" | "success"; children: React.ReactNode }) {
  return (
    <section
      className={cn(
        "space-y-3 rounded-xl border p-4",
        tone === "warning" && "border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40",
        tone === "success" && "border-green-300 dark:border-green-800 bg-green-50 dark:bg-green-950/40",
      )}
    >
      {children}
    </section>
  );
}

function BankDetails({ order }: { order: Order }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-lg bg-background p-3 text-sm">
      <dt className="text-muted-foreground">Monto</dt>
      <dd className="font-semibold">{formatPrice(amountDue(order))}</dd>
      <dt className="text-muted-foreground">Alias</dt>
      <dd className="font-semibold select-all">{SITE.bank.alias}</dd>
      <dt className="text-muted-foreground">Titular</dt>
      <dd>{SITE.bank.holder}</dd>
      {SITE.bank.bank && (
        <>
          <dt className="text-muted-foreground">Banco</dt>
          <dd>{SITE.bank.bank}</dd>
        </>
      )}
    </dl>
  );
}

// Compra de una gift card ya paga: verla o mandarla por WhatsApp.
function GiftCardReady({ card }: { card: GiftCard }) {
  const url = giftCardUrl(card);
  const text = `${card.recipientName ? `¡Hola ${card.recipientName}! ` : ""}Te regalo una gift card de ${SITE.name}: ${url}`;
  const later = card.sendAt && !card.sentAt ? card.sendAt : null;
  return (
    <Box tone="success">
      <p>
        <b>¡Tu gift card está lista!</b> También te la mandamos por email.
        {card.recipientEmail &&
          (later
            ? ` A ${card.recipientName || card.recipientEmail} se la mandamos el ${formatDateTime(later)}.`
            : card.sentAt && ` Ya se la mandamos a ${card.recipientName || card.recipientEmail}.`)}
      </p>
      <div className="flex flex-wrap gap-2">
        <Link href={`/regalo/${card.token}`} className={buttonVariants()}>
          Ver la gift card
        </Link>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(text)}`}
          target="_blank"
          rel="noopener"
          className={buttonVariants({ variant: "outline" })}
        >
          Mandarla por WhatsApp
        </a>
      </div>
    </Box>
  );
}

function NextStep({ order, giftCard }: { order: Order; giftCard: GiftCard | null }) {
  const digital = order.deliveryMethod === "digital";
  const expired = order.expiresAt !== null && order.expiresAt < new Date();
  const confirmMessage = whatsappUrl(`¡Hola! Quiero confirmar mi pedido #${order.number}.`);

  switch (order.status) {
    case "pendiente_pago":
      if (expired) {
        return (
          <Box tone="warning">
            <p>Venció el plazo para subir el comprobante{digital ? "." : " y la reserva se liberó."}</p>
          </Box>
        );
      }
      return (
        <Box tone="warning">
          <h2 className="font-semibold">1. Transferí</h2>
          <BankDetails order={order} />
          <h2 className="font-semibold">2. Subí el comprobante</h2>
          <p className="text-sm">
            {digital ? (
              <>
                Tenés tiempo hasta las <b>{formatDateTime(order.expiresAt!)}</b>. Cuando confirmemos el pago, te
                mandamos la gift card por email.
              </>
            ) : (
              <>
                Te guardamos los productos hasta las <b>{formatDateTime(order.expiresAt!)}</b>. Si no subís el
                comprobante antes, la reserva se libera.
              </>
            )}
          </p>
          <ReceiptUpload token={order.token} replacing={false} />
        </Box>
      );
    case "comprobante_recibido":
      return (
        <Box tone="success">
          <p>
            <b>Recibimos tu comprobante.</b> Lo revisamos y{" "}
            {digital
              ? "te mandamos la gift card por email cuando confirmemos el pago."
              : "te avisamos por email cuando confirmemos el pago. Tus productos quedan reservados."}
          </p>
          <details className="text-sm">
            <summary className="cursor-pointer text-muted-foreground">¿Te equivocaste de archivo?</summary>
            <div className="pt-3">
              <ReceiptUpload token={order.token} replacing />
            </div>
          </details>
        </Box>
      );
    case "pendiente_mp":
      if (expired) {
        return (
          <Box tone="warning">
            <p>El tiempo para pagar venció{digital ? "." : " y la reserva se liberó."}</p>
          </Box>
        );
      }
      if (order.mpPaymentStatus === "in_process" || order.mpPaymentStatus === "pending") {
        return (
          <Box tone="warning">
            <p>
              <b>Tu pago está en revisión en Mercado Pago.</b> Te avisamos por email apenas se acredite.
              {!digital && " Tus productos quedan reservados."}
            </p>
          </Box>
        );
      }
      return (
        <Box tone="warning">
          <p>
            <b>Todavía no recibimos el pago.</b>{" "}
            {order.mpPaymentStatus === "rejected" && "El último intento fue rechazado. "}
            {digital ? "Podés pagar" : "Te guardamos los productos"} hasta las <b>{formatDateTime(order.expiresAt!)}</b>.
          </p>
          {order.mpInitPoint && (
            <a href={order.mpInitPoint} className={buttonVariants()}>
              Pagar con Mercado Pago
            </a>
          )}
        </Box>
      );
    case "pendiente_confirmacion":
      return (
        <Box tone="warning">
          <p>
            <b>Para reservar tu pedido, escribinos por WhatsApp.</b> Hasta que te confirmemos, los
            productos no están reservados y se pueden vender en el local.
          </p>
          <a href={confirmMessage} target="_blank" rel="noopener" className={buttonVariants()}>
            Confirmar por WhatsApp
          </a>
          {order.expiresAt && (
            <p className="text-sm text-muted-foreground">
              Si no recibimos tu mensaje antes de las {formatDateTime(order.expiresAt)}, el pedido se
              cancela.
            </p>
          )}
        </Box>
      );
    case "confirmado":
      return (
        <Box tone="success">
          <p>
            <b>¡Tu pedido está reservado!</b> Pagás {formatPrice(amountDue(order))} en efectivo cuando
            retirás.
          </p>
        </Box>
      );
    case "pagado":
      return (
        <Box tone="success">
          <p>
            <b>¡Pago confirmado!</b> Te avisamos por email cuando esté listo para retirar.
          </p>
        </Box>
      );
    case "listo_para_retirar":
      return (
        <Box tone="success">
          <p>
            <b>¡Tu pedido está listo!</b> Ya podés pasar a retirarlo
            {order.paymentMethod === "efectivo" && <> (traé {formatPrice(amountDue(order))} en efectivo)</>}.
          </p>
        </Box>
      );
    case "entregado":
      if (giftCard) return <GiftCardReady card={giftCard} />;
      return (
        <Box tone="success">
          <p>
            <b>Pedido entregado.</b> ¡Gracias por tu compra!
          </p>
        </Box>
      );
    case "cancelado":
      return (
        <Box tone="warning">
          <p>
            <b>Pedido cancelado.</b> {order.cancelReason}
          </p>
        </Box>
      );
  }
}

async function findOrder(token: string) {
  const [order] = await db.select().from(orders).where(eq(orders.token, token)).limit(1);
  return order ?? null;
}

export default async function OrderPage({ params, searchParams }: PageProps<"/pedido/[token]">) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) notFound();

  let order = await findOrder(token);
  if (!order) notFound();

  // Vuelta desde Mercado Pago (?payment_id=...): verificar el pago con la API sin
  // esperar al webhook, que puede tardar unos segundos.
  const paymentId = (await searchParams).payment_id;
  if (order.status === "pendiente_mp" && typeof paymentId === "string" && /^\d+$/.test(paymentId)) {
    try {
      await processMercadoPagoPayment(paymentId);
      order = (await findOrder(token)) ?? order;
    } catch (error) {
      console.error(`[mp] No se pudo verificar el pago ${paymentId}:`, error);
    }
  }
  const items = await getOrderItems(order.id);
  const digital = order.deliveryMethod === "digital";
  const giftCard = digital ? ((await giftCardsOfOrder(order.id)).sold[0] ?? null) : null;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="space-y-1">
        <h1 className="text-3xl font-semibold">Pedido #{order.number}</h1>
        <p className="text-muted-foreground">
          {digital && order.status === "entregado" ? "Pagado" : STATUS_LABELS[order.status]} · {PAYMENT_LABELS[order.paymentMethod]}
          {order.giftCardAmount > 0 && order.paymentMethod !== "giftcard" && " + gift card"}
        </p>
      </div>

      <NextStep order={order} giftCard={giftCard} />
      {PENDING_STATUSES.includes(order.status) && !(order.expiresAt && order.expiresAt < new Date()) && (
        <CancelOrder token={order.token} />
      )}

      <section className="space-y-3 rounded-xl border p-4">
        <h2 className="font-semibold">Detalle</h2>
        <ul className="space-y-1 text-sm">
          {items.map((i) => (
            <li key={i.id} className="flex justify-between gap-2">
              <span>
                {i.quantity} × {i.name}
              </span>
              <span className="shrink-0">{formatPrice(i.unitPrice * i.quantity)}</span>
            </li>
          ))}
        </ul>
        {order.discountAmount > 0 && (
          <div className="flex justify-between border-t pt-2 text-sm text-green-700 dark:text-green-400">
            <span>{order.giftCardAmount > 0 && amountDue(order) > 0 ? "Descuentos" : `Descuento ${order.discountPercent}%`}</span>
            <span>− {formatPrice(order.discountAmount)}</span>
          </div>
        )}
        <div className="flex justify-between border-t pt-2 font-semibold">
          <span>Total</span>
          <span>{formatPrice(order.total)}</span>
        </div>
        {order.giftCardAmount > 0 && (
          <div className="space-y-1 text-sm">
            <div className="flex justify-between">
              <span>Gift card</span>
              <span>− {formatPrice(order.giftCardAmount)}</span>
            </div>
            {amountDue(order) > 0 && (
              <div className="flex justify-between font-semibold">
                <span>{PAYMENT_LABELS[order.paymentMethod]}</span>
                <span>{formatPrice(amountDue(order))}</span>
              </div>
            )}
            {order.status === "cancelado" && <p className="text-muted-foreground">El saldo volvió a la gift card.</p>}
          </div>
        )}
      </section>

      {!digital && (
        <section className="space-y-1 rounded-xl border p-4 text-sm">
          <h2 className="font-semibold">Retiro en el local</h2>
          <p>
            {SITE.address}, {SITE.city}
          </p>
          <p className="text-muted-foreground">{SITE.hours.join(" · ")}</p>
        </section>
      )}

      <p className="text-sm text-muted-foreground">
        Guardá este link para volver a tu pedido. También te lo mandamos por email a{" "}
        {order.customerEmail}. ¿Dudas?{" "}
        <a href={whatsappUrl(`¡Hola! Tengo una consulta sobre mi pedido #${order.number}.`)} target="_blank" rel="noopener" className="text-primary hover:underline">
          Escribinos por WhatsApp
        </a>
        .
      </p>
    </div>
  );
}
