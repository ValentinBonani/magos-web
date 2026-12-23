import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { cashShifts } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { getShiftDetail } from "@/lib/cash";
import { listAccounts } from "@/lib/funds";
import { formatPrice } from "@/lib/format";
import { formatDateTime } from "@/lib/order-rules";
import { formatDuration, formatTime } from "@/lib/play-tables";
import { argentinaToday } from "@/lib/stats";
import { CashBreakdown, DifferenceBadge, EventsList, MovementsList, OtherMethods } from "../shift-parts";

export default async function CashShiftPage({ params }: PageProps<"/admin/caja/[id]">) {
  await requireAdmin();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [shift] = await db.select().from(cashShifts).where(eq(cashShifts.id, id)).limit(1);
  if (!shift) notFound();
  if (shift.status === "abierta") redirect("/admin/caja");

  const [{ events, movements, summary }, accounts] = await Promise.all([getShiftDetail(shift), listAccounts()]);
  const accountNames = Object.fromEntries(accounts.map((a) => [a.id, a.name]));
  const closedAt = shift.closedAt!;
  const expected = shift.expectedAmount ?? summary.expected;
  const counted = shift.countedAmount ?? 0;
  const day = argentinaToday(shift.openedAt);

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Link href={`/admin/caja/historial?dia=${day}`} className="text-sm text-muted-foreground hover:underline">
          ← Historial
        </Link>
        <h1 className="text-2xl font-semibold">Turno de caja</h1>
        <DifferenceBadge difference={counted - expected} />
      </div>
      <p className="text-sm text-muted-foreground">
        {formatDateTime(shift.openedAt)} a {formatTime(closedAt)} ({formatDuration(closedAt.getTime() - shift.openedAt.getTime())})
      </p>

      <section className="grid gap-4 rounded-xl border p-4 sm:grid-cols-3">
        <div>
          <p className="text-sm text-muted-foreground">Debería haber</p>
          <p className="text-2xl font-semibold tabular-nums">{formatPrice(expected)}</p>
        </div>
        <div>
          <p className="text-sm text-muted-foreground">Contado</p>
          <p className="text-2xl font-semibold tabular-nums">{formatPrice(counted)}</p>
        </div>
        <div>
          <p className="text-sm text-muted-foreground">Diferencia</p>
          <p className="text-2xl font-semibold tabular-nums">
            {counted - expected > 0 ? "+" : counted - expected < 0 ? "−" : ""}
            {formatPrice(Math.abs(counted - expected))}
          </p>
        </div>
        {shift.takenAmount && (
          <p className="text-sm sm:col-span-3">
            Al cerrar se llevó {formatPrice(shift.takenAmount)}{" "}
            <Link href={`/admin/cuentas/${shift.takenAccountId}`} className="font-medium text-primary hover:underline">
              {accountNames[shift.takenAccountId!] ?? "?"}
            </Link>
            ; quedaron {formatPrice(counted - shift.takenAmount)} en la caja.
          </p>
        )}
        {(shift.openingNote || shift.closingNote) && (
          <div className="space-y-1 text-sm sm:col-span-3">
            {shift.openingNote && <p>Nota de apertura: {shift.openingNote}</p>}
            {shift.closingNote && <p>Nota de cierre: {shift.closingNote}</p>}
          </div>
        )}
      </section>

      <section className="space-y-2 rounded-xl border p-4">
        <CashBreakdown openingAmount={shift.openingAmount} summary={summary} />
        {summary.expected !== expected && (
          <p className="text-xs text-amber-700 dark:text-amber-400">
            Hoy da {formatPrice(summary.expected)}: algo cambió después del cierre (por ejemplo, se anuló una venta). Al
            cerrar daba {formatPrice(expected)}.
          </p>
        )}
        <div className="border-t pt-2">
          <p className="text-sm font-medium">Otros medios (referencia)</p>
          <OtherMethods summary={summary} />
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Ingresos y retiros</h2>
        <MovementsList movements={movements} accountNames={accountNames} />
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Cobros del turno</h2>
        <EventsList events={events} />
      </section>
    </div>
  );
}
