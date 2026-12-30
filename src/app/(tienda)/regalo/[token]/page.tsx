import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { formatPrice } from "@/lib/format";
import { formatGiftCardCode } from "@/lib/gift-card-code";
import { findGiftCardByToken, giftCardStatus } from "@/lib/gift-cards";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: "Gift card — Magos del Sur",
  // Quien tiene el link puede usarla: que no la indexen los buscadores.
  robots: { index: false, follow: false },
};

// La gift card para mostrar o reenviar: monto, código, dedicatoria y saldo.
export default async function GiftPage({ params }: PageProps<"/regalo/[token]">) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) notFound();
  const found = await findGiftCardByToken(token);
  if (!found) notFound();
  const { card, balance } = found;
  const status = giftCardStatus(card, balance);

  if (status === "pendiente" || status === "anulada") {
    return (
      <div className="mx-auto max-w-md space-y-2 py-12 text-center">
        <h1 className="text-2xl font-semibold">{status === "pendiente" ? "Todavía no está lista" : "Esta gift card no es válida"}</h1>
        <p className="text-muted-foreground">
          {status === "pendiente"
            ? "Vas a poder verla acá apenas se confirme el pago."
            : "Fue anulada. Si creés que es un error, escribinos."}
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md space-y-6">
      <section className="space-y-5 rounded-2xl bg-[var(--brand-black)] p-6 text-center text-white shadow-lg dark:border">
        <h1 className="text-lg font-semibold">Gift card de {SITE.name}</h1>
        <p className="text-5xl font-semibold tabular-nums">{formatPrice(balance)}</p>
        {balance < card.amount && <p className="text-sm text-white/70">Saldo que queda de {formatPrice(card.amount)}</p>}
        <p className="rounded-lg bg-white px-3 py-3 font-mono text-xl font-semibold tracking-wide text-black select-all">
          {formatGiftCardCode(card.code!)}
        </p>
        {(card.message || card.recipientName || card.buyerName) && (
          <div className="space-y-1 text-white/90">
            {card.recipientName && <p>Para {card.recipientName}</p>}
            {card.message && <p className="break-words whitespace-pre-line italic">“{card.message}”</p>}
            {card.buyerName && <p className="text-sm text-white/70">De {card.buyerName}</p>}
          </div>
        )}
      </section>
      <section className="space-y-2 text-sm">
        <h2 className="text-base font-semibold">Cómo se usa</h2>
        <p>En la web, poné el código al finalizar la compra. En el local, mostralo para juegos, mesas o lo que quieras.</p>
        <p>No vence, y si no la gastás entera te queda el saldo. Podés verlo siempre en este link.</p>
        <p className="text-muted-foreground">Quien tenga el código puede usarla: compartilo solo con quien la recibe.</p>
        <p className="text-muted-foreground">
          {SITE.address}, {SITE.city}. {SITE.hours.join(" · ")}
        </p>
      </section>
    </div>
  );
}
