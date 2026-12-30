import { eq } from "drizzle-orm";
import { db } from "@/db";
import { giftCards, type GiftCard } from "@/db/schema";
import { escapeHtml, sendEmail } from "@/lib/email";
import { formatPrice } from "@/lib/format";
import { formatGiftCardCode } from "@/lib/gift-card-code";
import { layout, p } from "@/lib/order-emails";
import { SITE } from "@/lib/site";

// Email con la gift card (código, saldo y dedicatoria). Devuelve false si no se pudo mandar.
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
        `<div style="background:#f4f2f6;border-radius:8px;padding:16px;margin:12px 0;text-align:center">
<div style="font-size:28px;font-weight:bold">${formatPrice(balance)}</div>
<div style="margin-top:8px;font-family:monospace;font-size:20px;letter-spacing:1px">${formatGiftCardCode(card.code)}</div>
</div>` +
        p("Mostrá este código en el local para usarla en juegos, mesas o lo que quieras. No vence, y si no la gastás entera te queda el saldo.") +
        p("Guardá el código: quien lo tenga puede usarla."),
    ),
  });
}

// Se la manda al email cargado en la compra y deja anotado cuándo.
export async function deliverGiftCard(card: GiftCard) {
  if (!card.recipientEmail) return false;
  const sent = await sendGiftCardEmail(card, card.amount, card.recipientEmail);
  if (sent) await db.update(giftCards).set({ sentAt: new Date() }).where(eq(giftCards.id, card.id));
  return sent;
}
