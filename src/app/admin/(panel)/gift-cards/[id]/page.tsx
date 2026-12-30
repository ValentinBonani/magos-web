import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { GiftCardMovementKind } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { formatPrice } from "@/lib/format";
import { formatGiftCardCode } from "@/lib/gift-card-code";
import { getGiftCardDetail, giftCardStatus } from "@/lib/gift-cards";
import { formatCardDate, GiftCardStatusBadge } from "../status";
import { CardActions } from "./card-actions";

const MOVEMENT_LABELS: Record<GiftCardMovementKind, string> = {
  carga: "Compra",
  uso: "Uso",
  devolucion: "Devolución",
  anulacion: "Anulación",
};

function Person({ label, name, email }: { label: string; name: string; email: string }) {
  if (!name && !email) return null;
  return (
    <p>
      <span className="text-muted-foreground">{label}:</span> {[name, email].filter(Boolean).join(" · ")}
    </p>
  );
}

export default async function GiftCardPage({ params }: PageProps<"/admin/gift-cards/[id]">) {
  await requireAdmin();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const detail = await getGiftCardDetail(id);
  if (!detail) notFound();
  const { card, balance, orderNumber, movements } = detail;
  const status = giftCardStatus(card, balance);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/admin/gift-cards" className="text-sm text-muted-foreground hover:underline">
          ← Gift cards
        </Link>
        <h1 className="font-mono text-2xl font-semibold">{card.code ? formatGiftCardCode(card.code) : "Sin código"}</h1>
        <GiftCardStatusBadge status={status} />
      </div>

      <div className="grid gap-4 md:grid-cols-[1fr_18rem]">
        <Card>
          <CardContent className="space-y-2 text-sm">
            <Person label="De" name={card.buyerName} email={card.buyerEmail} />
            <Person label="Para" name={card.recipientName} email={card.recipientEmail} />
            {card.message && <p className="whitespace-pre-line italic">“{card.message}”</p>}
            <p className="text-muted-foreground">
              Comprada el {formatCardDate(card.createdAt)}
              {card.orderId && orderNumber && (
                <>
                  {" "}
                  en la venta{" "}
                  <Link href={`/admin/pedidos/${card.orderId}`} className="underline">
                    #{orderNumber}
                  </Link>
                </>
              )}
            </p>
            {card.recipientEmail && !card.voidedAt && (
              <p className="text-muted-foreground">
                {card.sentAt
                  ? `Se le mandó el ${formatCardDate(card.sentAt)}.`
                  : card.sendAt
                    ? `Se le manda el ${formatCardDate(card.sendAt)}.`
                    : "Todavía no se le mandó."}
              </p>
            )}
            {card.voidedAt && (
              <p className="text-destructive">
                Anulada el {formatCardDate(card.voidedAt)}: {card.voidReason}
              </p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardContent className="space-y-1 text-sm">
            <p className="text-muted-foreground">Saldo</p>
            <p className="text-3xl font-semibold tabular-nums">{formatPrice(balance)}</p>
            <p className="text-muted-foreground">de {formatPrice(card.amount)}</p>
          </CardContent>
        </Card>
      </div>

      <CardActions
        id={card.id}
        defaultEmail={card.recipientEmail || card.buyerEmail}
        canResend={status === "activa"}
        canVoid={!card.orderId && (status === "pendiente" || (status === "activa" && balance === card.amount))}
        retireBalance={status === "activa" && balance < card.amount ? balance : null}
      />
      {card.orderId && status === "activa" && balance === card.amount && (
        <p className="text-sm text-muted-foreground">
          Para anularla, anulá{" "}
          <Link href={`/admin/pedidos/${card.orderId}`} className="underline">
            la venta #{orderNumber}
          </Link>
          .
        </p>
      )}

      {movements.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-lg font-semibold">Movimientos</h2>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Fecha</TableHead>
                <TableHead>Movimiento</TableHead>
                <TableHead>Dónde</TableHead>
                <TableHead className="text-right">Monto</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {movements.map(({ movement: m, orderNumber: number, tableName }) => (
                <TableRow key={m.id}>
                  <TableCell className="text-muted-foreground">{formatCardDate(m.createdAt)}</TableCell>
                  <TableCell>{MOVEMENT_LABELS[m.kind]}</TableCell>
                  <TableCell>
                    {m.orderId ? (
                      <Link href={`/admin/pedidos/${m.orderId}`} className="hover:underline">
                        #{number}
                      </Link>
                    ) : m.sessionId ? (
                      <Link href={`/admin/mesas/historial/${m.sessionId}`} className="hover:underline">
                        {tableName}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{formatPrice(m.amount)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
