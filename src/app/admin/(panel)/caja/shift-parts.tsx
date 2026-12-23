import Link from "next/link";
import type { CashEvent, CashMovement, ShiftSummary } from "@/lib/cash";
import { formatPrice } from "@/lib/format";
import { COUNTER_PAYMENT_LABELS } from "@/lib/order-rules";
import { formatTime } from "@/lib/play-tables";
import { cn } from "@/lib/utils";

function Row({ label, value, strong, muted }: { label: string; value: string; strong?: boolean; muted?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-4", strong && "text-base font-semibold", muted && "text-muted-foreground")}>
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}

// Cuentas del efectivo de un turno: apertura + cobros en efectivo + ingresos − retiros.
export function CashBreakdown({ openingAmount, summary }: { openingAmount: number; summary: ShiftSummary }) {
  return (
    <div className="space-y-1 text-sm">
      <Row label="Apertura" value={formatPrice(openingAmount)} />
      <Row label="Efectivo del Mostrador" value={`+ ${formatPrice(summary.cashBySource.mostrador)}`} />
      <Row label="Efectivo de las mesas" value={`+ ${formatPrice(summary.cashBySource.mesas)}`} />
      <Row label="Pedidos web pagados en efectivo" value={`+ ${formatPrice(summary.cashBySource.web)}`} />
      <Row label="Ingresos a mano" value={`+ ${formatPrice(summary.ingresos)}`} />
      <Row label="Retiros" value={`− ${formatPrice(summary.retiros)}`} />
      <div className="border-t pt-1">
        <Row label="Debería haber en la caja" value={formatPrice(summary.expected)} strong />
      </div>
    </div>
  );
}

// Referencia: lo cobrado en el local con otros medios (no entra a la caja física).
export function OtherMethods({ summary }: { summary: ShiftSummary }) {
  return (
    <div className="space-y-1 text-sm">
      <Row label="Transferencias" value={formatPrice(summary.transferencia)} muted />
      <Row label="Tarjeta" value={formatPrice(summary.tarjeta)} muted />
    </div>
  );
}

const SOURCE_LABELS: Record<CashEvent["source"], string> = { mostrador: "Mostrador", mesas: "Mesa", web: "Web" };

export function EventsList({ events }: { events: CashEvent[] }) {
  if (events.length === 0) return <p className="text-sm text-muted-foreground">Sin cobros.</p>;
  return (
    <ul className="divide-y rounded-lg border text-sm">
      {events.map((e, i) => (
        <li key={i}>
          <Link href={e.href} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1.5 hover:bg-muted/50">
            <span className="w-12 text-muted-foreground">{formatTime(e.at)}</span>
            <span className="w-20 text-muted-foreground">{SOURCE_LABELS[e.source]}</span>
            <span className="flex-1">{e.label}</span>
            <span className="text-muted-foreground">{COUNTER_PAYMENT_LABELS[e.method]}</span>
            <span className="w-24 text-right tabular-nums">{formatPrice(e.amount)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function MovementsList({
  movements,
  accountNames = {},
  onDelete,
}: {
  movements: CashMovement[];
  accountNames?: Record<string, string>;
  onDelete?: React.ReactNode[];
}) {
  if (movements.length === 0) return <p className="text-sm text-muted-foreground">Sin ingresos ni retiros.</p>;
  return (
    <ul className="divide-y rounded-lg border text-sm">
      {movements.map((m, i) => (
        <li key={m.id} className="flex items-center gap-3 px-3 py-1.5">
          <span className="w-12 text-muted-foreground">{formatTime(m.createdAt)}</span>
          <span className={cn("w-16 font-medium", m.kind === "retiro" ? "text-red-700 dark:text-red-400" : "text-green-700 dark:text-green-400")}>
            {m.kind === "retiro" ? "Retiro" : "Ingreso"}
          </span>
          <span className="flex-1">
            {m.reason}
            {m.accountId && (
              <span className="text-muted-foreground">
                {" "}
                · {m.kind === "retiro" ? "se lo llevó" : "lo puso"} {accountNames[m.accountId] ?? "?"}
              </span>
            )}
          </span>
          <span className="w-24 text-right tabular-nums">
            {m.kind === "retiro" ? "−" : "+"} {formatPrice(m.amount)}
          </span>
          {onDelete?.[i]}
        </li>
      ))}
    </ul>
  );
}

// "Sobraron $500" / "Faltaron $300" / "Cerró justo".
export function DifferenceBadge({ difference }: { difference: number }) {
  return (
    <span
      className={cn(
        "rounded-full px-2 py-0.5 text-xs font-medium",
        difference === 0 && "bg-green-600/10 text-green-700 dark:text-green-400",
        difference > 0 && "bg-amber-500/15 text-amber-700 dark:text-amber-400",
        difference < 0 && "bg-destructive/10 text-destructive",
      )}
    >
      {difference === 0 ? "Cerró justo" : difference > 0 ? `Sobraron ${formatPrice(difference)}` : `Faltaron ${formatPrice(-difference)}`}
    </span>
  );
}
