import { and, desc, gte, inArray, lt, ne } from "drizzle-orm";
import Link from "next/link";
import { db } from "@/db";
import { sessionPayments, sessionPlayers, tableSessions, type PaymentMethod } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { formatPrice } from "@/lib/format";
import { COUNTER_PAYMENT_LABELS } from "@/lib/order-rules";
import { formatDuration, formatTime } from "@/lib/play-tables";
import { addDays, argentinaToday, isDay } from "@/lib/stats";
import { cn } from "@/lib/utils";

const dayFormatter = new Intl.DateTimeFormat("es-AR", {
  timeZone: "UTC",
  weekday: "long",
  day: "numeric",
  month: "long",
});

// Mesas cerradas y anuladas de un día (por la hora en que se liberaron).
export default async function TablesHistoryPage({ searchParams }: PageProps<"/admin/mesas/historial">) {
  await requireAdmin();
  const { dia } = await searchParams;
  const today = argentinaToday();
  const day = isDay(dia) && dia <= today ? dia : today;

  const sessions = await db
    .select()
    .from(tableSessions)
    .where(
      and(
        ne(tableSessions.status, "abierta"),
        gte(tableSessions.closedAt, new Date(`${day}T00:00:00-03:00`)),
        lt(tableSessions.closedAt, new Date(`${addDays(day, 1)}T00:00:00-03:00`)),
      ),
    )
    .orderBy(desc(tableSessions.closedAt));
  const ids = sessions.map((s) => s.id);
  const [players, payments] = ids.length
    ? await Promise.all([
        db.select({ sessionId: sessionPlayers.sessionId }).from(sessionPlayers).where(inArray(sessionPlayers.sessionId, ids)),
        db
          .select({ sessionId: sessionPayments.sessionId, method: sessionPayments.method, amount: sessionPayments.amount })
          .from(sessionPayments)
          .where(inArray(sessionPayments.sessionId, ids)),
      ])
    : [[], []];

  const closed = sessions.filter((s) => s.status === "cerrada");
  const closedIds = new Set(closed.map((s) => s.id));
  const byMethod = new Map<PaymentMethod, number>();
  for (const p of payments) {
    if (closedIds.has(p.sessionId)) byMethod.set(p.method, (byMethod.get(p.method) ?? 0) + p.amount);
  }
  // Lo pagado con gift card no suma: esa plata entró al venderla.
  const gift = byMethod.get("giftcard") ?? 0;
  byMethod.delete("giftcard");
  const total = closed.reduce((sum, s) => sum + (s.total ?? 0), 0) - gift;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/admin/mesas" className="text-sm text-muted-foreground hover:underline">
          ← Mesas
        </Link>
        <h1 className="text-2xl font-semibold">Historial de mesas</h1>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Link href={`/admin/mesas/historial?dia=${addDays(day, -1)}`} className="rounded-lg border px-3 py-1.5 text-sm hover:bg-muted">
          ← Día anterior
        </Link>
        <span className="font-medium first-letter:uppercase">
          {dayFormatter.format(new Date(`${day}T00:00:00Z`))}
          {day === today && " (hoy)"}
        </span>
        {day < today && (
          <Link href={`/admin/mesas/historial?dia=${addDays(day, 1)}`} className="rounded-lg border px-3 py-1.5 text-sm hover:bg-muted">
            Día siguiente →
          </Link>
        )}
        <form className="ml-auto">
          <input
            type="date"
            name="dia"
            defaultValue={day}
            max={today}
            className="h-8 rounded-lg border bg-background px-2 text-sm"
            aria-label="Elegir día"
          />{" "}
          <button type="submit" className="rounded-lg border px-3 py-1.5 text-sm hover:bg-muted">
            Ver
          </button>
        </form>
      </div>

      <p className="text-sm text-muted-foreground">
        {closed.length} {closed.length === 1 ? "mesa cobrada" : "mesas cobradas"} · {formatPrice(total)}
        {[...byMethod].map(([method, amount]) => ` · ${COUNTER_PAYMENT_LABELS[method]} ${formatPrice(amount)}`)}
        {gift > 0 && ` · aparte, con gift card ${formatPrice(gift)}`}
      </p>

      {sessions.length === 0 ? (
        <p className="text-sm text-muted-foreground">No hay mesas cerradas ese día.</p>
      ) : (
        <ul className="divide-y rounded-lg border text-sm">
          {sessions.map((s) => {
            const people = players.filter((p) => p.sessionId === s.id).length;
            const voided = s.status === "anulada";
            return (
              <li key={s.id}>
                <Link
                  href={`/admin/mesas/historial/${s.id}`}
                  className={cn("flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2 hover:bg-muted/50", voided && "text-muted-foreground")}
                >
                  <span className="font-medium">{s.tableName}</span>
                  {s.name && <span>{s.name}</span>}
                  <span className="text-muted-foreground">
                    {formatTime(s.startedAt)} a {formatTime(s.closedAt!)} ({formatDuration(s.closedAt!.getTime() - s.startedAt.getTime())})
                  </span>
                  <span className="text-muted-foreground">
                    {people} {people === 1 ? "persona" : "personas"}
                  </span>
                  <span className={cn("ml-auto font-medium", voided && "line-through")}>{formatPrice(s.total ?? 0)}</span>
                  {voided && (
                    <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">Anulada</span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
