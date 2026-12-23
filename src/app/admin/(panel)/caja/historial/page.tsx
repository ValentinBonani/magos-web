import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { dayCash } from "@/lib/cash";
import { listAccounts } from "@/lib/funds";
import { formatPrice } from "@/lib/format";
import { formatTime } from "@/lib/play-tables";
import { addDays, argentinaToday, isDay } from "@/lib/stats";
import { DifferenceBadge, EventsList } from "../shift-parts";

const dayFormatter = new Intl.DateTimeFormat("es-AR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });

export default async function CashHistoryPage({ searchParams }: PageProps<"/admin/caja/historial">) {
  await requireAdmin();
  const { dia } = await searchParams;
  const today = argentinaToday();
  const day = isDay(dia) && dia <= today ? dia : today;
  const [{ shifts, outside, outsideSummary }, accounts] = await Promise.all([dayCash(day, addDays(day, 1)), listAccounts()]);
  const accountNames = Object.fromEntries(accounts.map((a) => [a.id, a.name]));

  // Totales del día: turnos + fuera de turno.
  const cashSales = shifts.reduce((s, d) => s + d.summary.cashSales, 0) + outsideSummary.cashSales;
  const transferencia = shifts.reduce((s, d) => s + d.summary.transferencia, 0) + outsideSummary.transferencia;
  const tarjeta = shifts.reduce((s, d) => s + d.summary.tarjeta, 0) + outsideSummary.tarjeta;

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/admin/caja" className="text-sm text-muted-foreground hover:underline">
          ← Caja
        </Link>
        <h1 className="text-2xl font-semibold">Historial de caja</h1>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Link href={`/admin/caja/historial?dia=${addDays(day, -1)}`} className="rounded-lg border px-3 py-1.5 text-sm hover:bg-muted">
          ← Día anterior
        </Link>
        <span className="font-medium first-letter:uppercase">
          {dayFormatter.format(new Date(`${day}T00:00:00Z`))}
          {day === today && " (hoy)"}
        </span>
        {day < today && (
          <Link href={`/admin/caja/historial?dia=${addDays(day, 1)}`} className="rounded-lg border px-3 py-1.5 text-sm hover:bg-muted">
            Día siguiente →
          </Link>
        )}
        <form className="ml-auto">
          <input type="date" name="dia" defaultValue={day} max={today} className="h-8 rounded-lg border bg-background px-2 text-sm" aria-label="Elegir día" />{" "}
          <button type="submit" className="rounded-lg border px-3 py-1.5 text-sm hover:bg-muted">
            Ver
          </button>
        </form>
      </div>

      <section className="grid gap-4 rounded-xl border p-4 sm:grid-cols-3">
        <div>
          <p className="text-sm text-muted-foreground">Cobrado en efectivo</p>
          <p className="text-2xl font-semibold tabular-nums">{formatPrice(cashSales)}</p>
        </div>
        <div>
          <p className="text-sm text-muted-foreground">Transferencias</p>
          <p className="text-2xl font-semibold tabular-nums">{formatPrice(transferencia)}</p>
        </div>
        <div>
          <p className="text-sm text-muted-foreground">Tarjeta</p>
          <p className="text-2xl font-semibold tabular-nums">{formatPrice(tarjeta)}</p>
        </div>
        <p className="text-xs text-muted-foreground sm:col-span-3">
          Cobros del local (Mostrador, mesas y pedidos web en efectivo al retirar), dentro y fuera de los turnos de caja.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Turnos</h2>
        {shifts.length === 0 ? (
          <p className="text-sm text-muted-foreground">No se abrió la caja ese día.</p>
        ) : (
          <ul className="divide-y rounded-lg border text-sm">
            {shifts.map(({ shift, summary }) => {
              const open = shift.status === "abierta";
              const expected = shift.expectedAmount ?? summary.expected;
              return (
                <li key={shift.id}>
                  <Link
                    href={open ? "/admin/caja" : `/admin/caja/${shift.id}`}
                    className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2 hover:bg-muted/50"
                  >
                    <span className="font-medium">
                      {formatTime(shift.openedAt)} a {open ? "ahora" : formatTime(shift.closedAt!)}
                    </span>
                    <span className="text-muted-foreground">Apertura {formatPrice(shift.openingAmount)}</span>
                    <span className="text-muted-foreground">Debería haber {formatPrice(expected)}</span>
                    {open ? (
                      <span className="ml-auto rounded-full bg-green-600/10 px-2 py-0.5 text-xs font-medium text-green-700 dark:text-green-400">
                        Abierta
                      </span>
                    ) : (
                      <>
                        <span className="text-muted-foreground">Contado {formatPrice(shift.countedAmount ?? 0)}</span>
                        {shift.takenAmount && (
                          <span className="text-muted-foreground">
                            Se llevó {formatPrice(shift.takenAmount)} {accountNames[shift.takenAccountId!] ?? "?"}
                          </span>
                        )}
                        <span className="ml-auto">
                          <DifferenceBadge difference={(shift.countedAmount ?? 0) - expected} />
                        </span>
                      </>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {outside.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">Fuera de turno</h2>
          <p className="text-sm text-muted-foreground">
            Cobros hechos con la caja cerrada: efectivo {formatPrice(outsideSummary.cashSales)} · transferencias{" "}
            {formatPrice(outsideSummary.transferencia)} · tarjeta {formatPrice(outsideSummary.tarjeta)}.
          </p>
          <EventsList events={outside} />
        </section>
      )}
    </div>
  );
}
