import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { giftCards, type GiftCard, type Order } from "@/db/schema";
import { escapeHtml, sendEmail } from "@/lib/email";
import { formatPrice } from "@/lib/format";
import { formatGiftCardCode } from "@/lib/gift-card-code";
import { giftCardsOfOrder, giftCardsToDeliver } from "@/lib/gift-cards";
import { button, layout, p } from "@/lib/order-emails";
import { formatDateTime } from "@/lib/order-rules";
import { SITE, siteUrl } from "@/lib/site";

export const giftCardUrl = (card: Pick<GiftCard, "token">) => `${siteUrl()}/regalo/${card.token}`;

function cardBox(card: GiftCard, balance: number) {
  return `<div style="background:#f4f2f6;border-radius:8px;padding:16px;margin:12px 0;text-align:center">
<div style="font-size:28px;font-weight:bold">${formatPrice(balance)}</div>
<div style="margin-top:8px;font-family:monospace;font-size:20px;letter-spacing:1px">${formatGiftCardCode(card.code!)}</div>
</div>`;
}

const howToUse = () =>
  p("Usá el código al finalizar tu compra en la web, o mostralo en el local para juegos, mesas o lo que quieras. No vence, y si no la gastás entera te queda el saldo.") +
  p("Guardá el código: quien lo tenga puede usarla.");

// La gift card para quien la recibe. Devuelve false si no se pudo mandar.
export async function sendGiftCardEmail(card: GiftCard, balance: number, to: string) {
  if (!card.code) return false;
  const greeting = card.recipientName ? `¡Hola ${escapeHtml(card.recipientName)}! ` : "";
  const from = card.buyerName ? ` de parte de <b>${escapeHtml(card.buyerName)}</b>` : "";
  const message = card.message
    ? `<blockquote style="margin:0 0 12px;padding:8px 16px;border-left:3px solid #a88cc0;line-height:1.5">${escapeHtml(card.message).replace(/\r?\n/g, "<br>")}</blockquote>`
    : "";
  return sendEmail({
    to,
    subject: `Gift card de ${SITE.name}`,
    html: layout(
      "Una gift card para jugar",
      p(`${greeting}Esta es una gift card de ${escapeHtml(SITE.name)}${from}.`) +
        message +
        cardBox(card, balance) +
        button(giftCardUrl(card), "Ver la gift card") +
        howToUse(),
    ),
  });
}

// Se la manda al email cargado en la compra. Se anota antes de mandar y se borra si falla:
// así dos corridas simultáneas no la mandan dos veces.
export async function deliverGiftCard(card: GiftCard, balance: number) {
  if (!card.recipientEmail || balance <= 0) return false;
  const claimed = await db
    .update(giftCards)
    .set({ sentAt: new Date() })
    .where(and(eq(giftCards.id, card.id), isNull(giftCards.sentAt), isNull(giftCards.voidedAt)))
    .returning({ id: giftCards.id });
  if (claimed.length === 0) return false;
  const sent = await sendGiftCardEmail(card, balance, card.recipientEmail);
  if (!sent) await db.update(giftCards).set({ sentAt: null }).where(eq(giftCards.id, card.id));
  return sent;
}

export async function markGiftCardSent(id: string) {
  await db.update(giftCards).set({ sentAt: new Date() }).where(eq(giftCards.id, id));
}

// Las que llegaron a su fecha de envío (la llama la tarea de cada 5 minutos).
export async function deliverScheduledGiftCards() {
  let sent = 0;
  for (const { card, balance } of await giftCardsToDeliver()) if (await deliverGiftCard(card, balance)) sent++;
  return sent;
}

// Se acreditó la compra web: al comprador, con el link para reenviarla; y al agasajado, si
// cargaron su email y no quedó programada para más adelante.
export async function sendGiftCardPurchaseEmails(order: Order) {
  const { sold } = await giftCardsOfOrder(order.id);
  for (const card of sold) {
    if (!card.code) continue;
    const later = card.sendAt && card.sendAt > new Date() ? card.sendAt : null;
    const who = escapeHtml(card.recipientName || card.recipientEmail);
    const delivery = !card.recipientEmail
      ? p("Reenviale este email o pasale el link a quien se la regalás.")
      : later
        ? p(`Se la mandamos por email a <b>${who}</b> el <b>${formatDateTime(later)}</b>.`)
        : p(`También se la mandamos por email a <b>${who}</b>.`);
    await sendEmail({
      to: order.customerEmail,
      subject: `Tu gift card de ${SITE.name} (pedido #${order.number})`,
      html: layout(
        "¡Tu gift card está lista!",
        p(`¡Hola ${escapeHtml(order.customerName)}! Recibimos el pago de tu pedido <b>#${order.number}</b>.`) +
          cardBox(card, card.amount) +
          button(giftCardUrl(card), "Ver la gift card") +
          delivery +
          howToUse(),
      ),
    });
    if (!later) await deliverGiftCard(card, card.amount);
  }
}
