import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PERIODS, type Period } from "@/lib/stats";

// Selector de período y comparación, compartidos por Estadísticas y Visitas.

// "2026-11-03" -> "03/11/2026"
const dmy = (day: string) => day.split("-").reverse().join("/");

// "+15%" / "−8%"; sin datos en el período anterior no hay porcentaje.
export function Change(props: { now: number; before: number; prevLabel: string; empty: string }) {
  const { now, before, prevLabel, empty } = props;
  if (before === 0) {
    return (
      <p className="text-xs text-muted-foreground">
        {empty} en {prevLabel}
      </p>
    );
  }
  const pct = Math.round(((now - before) / before) * 100);
  const tone = pct > 0 ? "text-green-700 dark:text-green-400" : pct < 0 ? "text-red-700 dark:text-red-400" : "text-muted-foreground";
  return (
    <p className="text-xs text-muted-foreground">
      <span className={`font-medium ${tone}`}>
        {pct > 0 ? "▲ +" : pct < 0 ? "▼ −" : ""}
        {Math.abs(pct)}%
      </span>{" "}
      vs. {prevLabel}
    </p>
  );
}

export function PeriodPicker(props: { basePath: string; period: Period; today: string; invalidRange: boolean }) {
  const { basePath, period, today, invalidRange } = props;
  return (
    <>
      <div className="flex flex-wrap items-end gap-2">
        {PERIODS.map((p) => (
          <Link
            key={p.key}
            href={`${basePath}?periodo=${p.key}`}
            className={buttonVariants({ variant: period.key === p.key ? "default" : "outline", size: "sm" })}
          >
            {p.label}
          </Link>
        ))}
        <form className="flex flex-wrap items-end gap-2" action={basePath}>
          <input type="hidden" name="periodo" value="rango" />
          <div className="space-y-1">
            <Label htmlFor="desde" className="text-xs">Desde</Label>
            <Input id="desde" name="desde" type="date" max={today} defaultValue={period.from} required className="h-8" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="hasta" className="text-xs">Hasta</Label>
            <Input id="hasta" name="hasta" type="date" max={today} defaultValue={period.to} required className="h-8" />
          </div>
          <button
            type="submit"
            className={buttonVariants({ variant: period.key === "rango" ? "default" : "outline", size: "sm" })}
          >
            Ver rango
          </button>
        </form>
      </div>
      {invalidRange && (
        <p className="text-sm text-destructive">
          Rango inválido: elegí fechas hasta hoy, con &quot;desde&quot; antes que &quot;hasta&quot; y
          como máximo un año. Se muestra este mes.
        </p>
      )}

      <p className="text-sm text-muted-foreground">
        <span className="font-medium text-foreground">{period.label}</span> (
        {period.from === period.to ? dmy(period.from) : `${dmy(period.from)} al ${dmy(period.to)}`}
        ), comparado con {period.prevLabel}.
      </p>
    </>
  );
}
