import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { formatPrice } from "@/lib/format";
import { COUNTER_PAYMENT_LABELS, formatDateTime } from "@/lib/order-rules";
import { formatDuration, formatTime } from "@/lib/play-tables";
import { argentinaToday } from "@/lib/stats";
import { getSessionDetail, playerEndsAt } from "@/lib/table-sessions";
import { VoidButton } from "./void-button";

export default async function TableSessionPage({ params }: PageProps<"/admin/mesas/historial/[id]">) {
  await requireAdmin();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const detail = await getSessionDetail(id);
  if (!detail) notFound();
  const { session, players, items, payments, totals } = detail;
  // Una mesa abierta se maneja desde su pantalla.
  if (session.status === "abierta") redirect(session.tableId ? `/admin/mesas/${session.tableId}` : "/admin/mesas");
  const closedAt = session.closedAt!;
  const day = argentinaToday(closedAt);

  return (
    <div className="max-w-2xl space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Link href={`/admin/mesas/historial?dia=${day}`} className="text-sm text-muted-foreground hover:underline">
          ← Historial
        </Link>
        <h1 className="text-2xl font-semibold">
          {session.tableName}
          {session.name && ` · ${session.name}`}
        </h1>
        {session.status === "anulada" && (
          <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">Anulada</span>
        )}
      </div>

      <p className="text-sm text-muted-foreground">
        {formatDateTime(session.startedAt)} a {formatTime(closedAt)} ·{" "}
        {formatDuration(closedAt.getTime() - session.startedAt.getTime())}
      </p>
      {session.status === "anulada" && session.voidReason && (
        <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm">Motivo de la anulación: {session.voidReason}</p>
      )}

      <section className="space-y-2">
        <h2 className="font-semibold">Personas ({players.length})</h2>
        {players.length === 0 ? (
          <p className="text-sm text-muted-foreground">Solo consumieron.</p>
        ) : (
          <ul className="divide-y rounded-lg border text-sm">
            {players.map((p, i) => (
              <li key={p.id} className="flex gap-3 px-3 py-2">
                <span className="w-20 font-medium">Persona {i + 1}</span>
                <span className="flex-1">
                  {p.turnName}{" "}
                  <span className="text-muted-foreground">
                    ({formatTime(p.startedAt)} a {formatTime(playerEndsAt(p))})
                  </span>
                </span>
                <span>{formatPrice(p.price)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {items.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-semibold">Consumos</h2>
          <ul className="divide-y rounded-lg border text-sm">
            {items.map((i) => (
              <li key={i.id} className="flex gap-3 px-3 py-2">
                <span className="flex-1">
                  {i.quantity} × {i.name}
                </span>
                <span>{formatPrice(i.unitPrice * i.quantity)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-1 rounded-lg border p-3 text-sm">
        <div className="flex justify-between">
          <span>Turnos</span>
          <span>{formatPrice(totals.turns)}</span>
        </div>
        <div className="flex justify-between">
          <span>Consumos</span>
          <span>{formatPrice(totals.consumed)}</span>
        </div>
        <div className="flex justify-between pt-1 text-base font-semibold">
          <span>Total</span>
          <span>{formatPrice(totals.total)}</span>
        </div>
        {payments.length > 0 && (
          <ul className="space-y-0.5 border-t pt-2 text-muted-foreground">
            {payments.map((p) => (
              <li key={p.id} className="flex justify-between">
                <span>
                  {formatTime(p.createdAt)} · {COUNTER_PAYMENT_LABELS[p.method]}
                </span>
                <span>{formatPrice(p.amount)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {session.status === "cerrada" && <VoidButton sessionId={session.id} backTo={`/admin/mesas/historial?dia=${day}`} />}
    </div>
  );
}
