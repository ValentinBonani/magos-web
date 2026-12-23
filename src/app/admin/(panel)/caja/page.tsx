import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { getOpenShift, getShiftDetail, lastCountedAmount, type CashShift } from "@/lib/cash";
import { listAccounts } from "@/lib/funds";
import { formatPrice } from "@/lib/format";
import { formatDateTime } from "@/lib/order-rules";
import { formatDuration, requestTime } from "@/lib/play-tables";
import { CloseShiftForm, DeleteMovementButton, MovementForm, OpenShiftForm } from "./cash-forms";
import { CashBreakdown, EventsList, MovementsList, OtherMethods } from "./shift-parts";

export default async function CashPage() {
  await requireAdmin();
  const shift = await getOpenShift();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h1 className="text-2xl font-semibold">Caja</h1>
        <Link href="/admin/caja/historial" className="text-sm text-primary hover:underline">
          Historial
        </Link>
      </div>
      {shift ? <OpenShift shift={shift} /> : <OpenShiftForm suggested={await lastCountedAmount()} />}
    </div>
  );
}

async function OpenShift({ shift }: { shift: CashShift }) {
  const now = requestTime();
  const [{ events, movements, summary }, accountRows] = await Promise.all([
    getShiftDetail(shift, new Date(now)),
    listAccounts(),
  ]);
  const accounts = accountRows.map(({ id, name, kind }) => ({ id, name, kind }));
  const accountNames = Object.fromEntries(accounts.map((a) => [a.id, a.name]));

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
      <div className="space-y-6">
        <p className="text-sm text-muted-foreground">
          <span className="font-medium text-green-700 dark:text-green-400">Caja abierta</span> desde{" "}
          {formatDateTime(shift.openedAt)} ({formatDuration(now - shift.openedAt.getTime())}) con{" "}
          {formatPrice(shift.openingAmount)}
          {shift.openingNote && ` · ${shift.openingNote}`}
        </p>

        <section className="space-y-3 rounded-xl border p-4">
          <CashBreakdown openingAmount={shift.openingAmount} summary={summary} />
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Ingresos y retiros</h2>
          <MovementForm shiftId={shift.id} accounts={accounts} />
          <MovementsList
            movements={movements}
            accountNames={accountNames}
            onDelete={movements.map((m) => <DeleteMovementButton key={m.id} id={m.id} />)} />
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold">Cobros del turno</h2>
          <EventsList events={events} />
        </section>
      </div>

      <aside className="h-fit space-y-5 rounded-xl border p-4">
        <div>
          <p className="text-sm text-muted-foreground">Debería haber en la caja</p>
          <p className="text-3xl font-semibold tabular-nums">{formatPrice(summary.expected)}</p>
        </div>
        <div className="space-y-1 border-t pt-3">
          <p className="text-sm font-medium">Otros medios (referencia)</p>
          <OtherMethods summary={summary} />
        </div>
        <div className="border-t pt-3">
          <CloseShiftForm shiftId={shift.id} expected={summary.expected} accounts={accounts} />
        </div>
      </aside>
    </div>
  );
}
