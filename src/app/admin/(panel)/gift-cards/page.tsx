import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireAdmin } from "@/lib/auth";
import { formatPrice } from "@/lib/format";
import { formatGiftCardCode } from "@/lib/gift-card-code";
import {
  GIFT_CARDS_PER_PAGE,
  giftCardStatus,
  listGiftCards,
  outstandingBalance,
  type GiftCardStatus,
} from "@/lib/gift-cards";
import { formatCardDate, GIFT_CARD_STATUS, GiftCardStatusBadge } from "./status";

const FILTERS: { key: GiftCardStatus | "todas"; label: string }[] = [
  { key: "todas", label: "Todas" },
  ...(Object.keys(GIFT_CARD_STATUS) as GiftCardStatus[]).map((key) => ({ key, label: GIFT_CARD_STATUS[key].label })),
];

export default async function GiftCardsPage({ searchParams }: PageProps<"/admin/gift-cards">) {
  await requireAdmin();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const filter = FILTERS.find((f) => f.key === sp.estado)?.key ?? "todas";
  const page = Math.max(1, Math.floor(Number(sp.pagina)) || 1);

  const [{ rows, total }, outstanding] = await Promise.all([
    listGiftCards({ q, status: filter === "todas" ? null : filter, page }),
    outstandingBalance(),
  ]);
  const pages = Math.max(1, Math.ceil(total / GIFT_CARDS_PER_PAGE));
  const href = (changes: { estado?: string; pagina?: number }) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    const estado = changes.estado ?? filter;
    if (estado !== "todas") params.set("estado", estado);
    if (changes.pagina && changes.pagina > 1) params.set("pagina", String(changes.pagina));
    const query = params.toString();
    return `/admin/gift-cards${query ? `?${query}` : ""}`;
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Gift cards</h1>
        <p className="text-sm text-muted-foreground">
          Saldo sin usar entre todas: <b className="text-foreground tabular-nums">{formatPrice(outstanding)}</b>. Los montos
          para elegir se cambian en{" "}
          <Link href="/admin/configuracion" className="underline">
            Configuración
          </Link>
          .
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <form className="flex gap-2" action="/admin/gift-cards">
          {filter !== "todas" && <input type="hidden" name="estado" value={filter} />}
          <Input name="q" defaultValue={q} placeholder="Código, nombre o email" aria-label="Buscar gift cards" className="w-64" />
          <button type="submit" className={buttonVariants({ variant: "outline" })}>
            Buscar
          </button>
        </form>
        <div className="flex flex-wrap items-center gap-1">
          {FILTERS.map((f) => (
            <Link
              key={f.key}
              href={href({ estado: f.key })}
              className={buttonVariants({ variant: filter === f.key ? "default" : "ghost", size: "sm" })}
            >
              {f.label}
            </Link>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {q || filter !== "todas" ? "No hay gift cards que coincidan." : "Todavía no se vendió ninguna gift card."}
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Código</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead>De</TableHead>
              <TableHead>Para</TableHead>
              <TableHead className="text-right">Monto</TableHead>
              <TableHead className="text-right">Saldo</TableHead>
              <TableHead>Fecha</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(({ card, balance }) => (
              <TableRow key={card.id}>
                <TableCell>
                  <Link href={`/admin/gift-cards/${card.id}`} className="font-mono font-medium hover:underline">
                    {card.code ? formatGiftCardCode(card.code) : "Sin código"}
                  </Link>
                </TableCell>
                <TableCell>
                  <GiftCardStatusBadge status={giftCardStatus(card, balance)} />
                </TableCell>
                <TableCell>{card.buyerName || card.buyerEmail || "—"}</TableCell>
                <TableCell>{card.recipientName || card.recipientEmail || "—"}</TableCell>
                <TableCell className="text-right tabular-nums">{formatPrice(card.amount)}</TableCell>
                <TableCell className="text-right font-medium tabular-nums">{formatPrice(balance)}</TableCell>
                <TableCell className="text-muted-foreground">{formatCardDate(card.createdAt)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      {pages > 1 && (
        <div className="flex items-center gap-2 text-sm">
          {page > 1 && (
            <Link href={href({ pagina: page - 1 })} className={buttonVariants({ variant: "outline", size: "sm" })}>
              ← Anterior
            </Link>
          )}
          <span className="text-muted-foreground">
            Página {page} de {pages}
          </span>
          {page < pages && (
            <Link href={href({ pagina: page + 1 })} className={buttonVariants({ variant: "outline", size: "sm" })}>
              Siguiente →
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
