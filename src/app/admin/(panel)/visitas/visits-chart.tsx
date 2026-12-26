"use client";

import { useState } from "react";

type Bar = { key: string; label: string; visits: number };

const HEIGHT = 200;
const MAX_X_LABELS = 8;

// Tope del eje: 3 líneas en números enteros "lindos" (múltiplos de 1, 2 o 5).
function niceMax(value: number) {
  const step = Math.max(1, value / 3);
  const magnitude = 10 ** Math.floor(Math.log10(step));
  return [1, 2, 5, 10].find((m) => m * magnitude >= step)! * magnitude * 3;
}

const number = new Intl.NumberFormat("es-AR");

export function VisitsChart({ bars, unit }: { bars: Bar[]; unit: "dia" | "mes" }) {
  const [active, setActive] = useState<number | null>(null);
  const max = niceMax(Math.max(0, ...bars.map((b) => b.visits)));
  const ticks = [max / 3, (2 * max) / 3, max];
  const labelEvery = Math.ceil(bars.length / MAX_X_LABELS);
  const current = active === null ? null : bars[active];

  return (
    <div className="space-y-3">
      <h2 className="text-lg font-semibold">Visitas por {unit === "mes" ? "mes" : "día"}</h2>
      <div className="flex gap-2">
        {/* Eje Y */}
        <div className="relative w-10 shrink-0 text-right text-xs text-muted-foreground" style={{ height: HEIGHT }}>
          {[0, ...ticks].map((t) => (
            <span key={t} className="absolute right-0 translate-y-1/2" style={{ bottom: `${(t / max) * 100}%` }}>
              {number.format(t)}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative" style={{ height: HEIGHT }} onMouseLeave={() => setActive(null)}>
            {ticks.map((t) => (
              <div key={t} className="absolute inset-x-0 border-t border-border/60" style={{ bottom: `${(t / max) * 100}%` }} />
            ))}
            <div className="absolute inset-x-0 bottom-0 border-t border-border" />
            <div className="absolute inset-0 flex items-end gap-0.5">
              {bars.map((b, i) => (
                <div
                  key={b.key}
                  className="flex h-full min-w-0 flex-1 items-end justify-center"
                  onMouseEnter={() => setActive(i)}
                  onClick={() => setActive(i)}
                  style={{ opacity: active === null || active === i ? 1 : 0.55 }}
                >
                  <div className="w-full max-w-10 rounded-t-[4px] bg-primary" style={{ height: `${(b.visits / max) * 100}%` }} />
                </div>
              ))}
            </div>
            {current && active !== null && (
              <p
                className="pointer-events-none absolute top-0 z-10 rounded-lg border bg-popover px-2 py-1 text-xs whitespace-nowrap shadow-md"
                style={
                  active < bars.length / 2
                    ? { left: `calc(${((active + 1) / bars.length) * 100}% + 4px)` }
                    : { right: `calc(${((bars.length - active) / bars.length) * 100}% + 4px)` }
                }
              >
                <span className="font-semibold">{number.format(current.visits)}</span>{" "}
                {current.visits === 1 ? "visita" : "visitas"} · {current.label}
              </p>
            )}
          </div>
          {/* Eje X: algunas fechas */}
          <div className="relative mt-1 h-4 text-xs text-muted-foreground">
            {bars.map((b, i) =>
              i % labelEvery === 0 ? (
                <span
                  key={b.key}
                  className="absolute -translate-x-1/2 whitespace-nowrap"
                  style={{ left: `${((i + 0.5) / bars.length) * 100}%` }}
                >
                  {b.label}
                </span>
              ) : null,
            )}
          </div>
        </div>
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer text-muted-foreground">Ver como tabla</summary>
        <table className="mt-2 w-full max-w-xs">
          <thead>
            <tr className="border-b text-left text-muted-foreground">
              <th className="py-1 font-medium">{unit === "mes" ? "Mes" : "Día"}</th>
              <th className="py-1 text-right font-medium">Visitas</th>
            </tr>
          </thead>
          <tbody>
            {bars.map((b) => (
              <tr key={b.key} className="border-b last:border-0">
                <td className="py-1">{b.label}</td>
                <td className="py-1 text-right tabular-nums">{number.format(b.visits)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
