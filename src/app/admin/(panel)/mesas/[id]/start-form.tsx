"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatPrice } from "@/lib/format";
import { formatMinutes } from "@/lib/play-tables";
import { startSession } from "../actions";

type Turn = { id: string; name: string; minutes: number; price: number };

export function StartForm({ tableId, turns }: { tableId: string; turns: Turn[] }) {
  const [name, setName] = useState("");
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  const people = Object.values(counts).reduce((a, b) => a + b, 0);
  const total = turns.reduce((sum, t) => sum + t.price * (counts[t.id] ?? 0), 0);
  const setCount = (id: string, n: number) => setCounts((c) => ({ ...c, [id]: Math.max(0, Math.min(30, n)) }));

  function start() {
    setError(undefined);
    startTransition(async () => {
      const r = await startSession({
        tableId,
        name,
        players: Object.entries(counts).map(([turnTypeId, count]) => ({ turnTypeId, count })),
      });
      if (r.error) setError(r.error);
    });
  }

  return (
    <div className="max-w-lg space-y-5 rounded-xl border p-5">
      <div className="space-y-1">
        <label htmlFor="session-name" className="text-sm font-medium">
          Nombre (opcional)
        </label>
        <Input
          id="session-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ej.: Juan +3"
          maxLength={60}
          autoFocus
        />
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium">Personas y turnos</p>
        {turns.length === 0 && (
          <p className="text-sm text-muted-foreground">No hay tipos de turno cargados (Mesas y turnos).</p>
        )}
        <ul className="divide-y rounded-lg border">
          {turns.map((t) => (
            <li key={t.id} className="flex items-center gap-3 px-3 py-2">
              <span className="flex-1">
                {t.name}{" "}
                <span className="text-sm text-muted-foreground">
                  ({formatMinutes(t.minutes)} · {formatPrice(t.price)} c/u)
                </span>
              </span>
              <Button variant="outline" size="icon-sm" onClick={() => setCount(t.id, (counts[t.id] ?? 0) - 1)} aria-label={`Restar ${t.name}`}>
                −
              </Button>
              <span className="w-6 text-center font-medium">{counts[t.id] ?? 0}</span>
              <Button variant="outline" size="icon-sm" onClick={() => setCount(t.id, (counts[t.id] ?? 0) + 1)} aria-label={`Sumar ${t.name}`}>
                +
              </Button>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted-foreground">
          Se pueden sumar personas más tarde. Sin personas, la mesa queda solo para consumir.
        </p>
      </div>

      <div className="flex items-center justify-between gap-3 border-t pt-4">
        <span className="text-sm text-muted-foreground">
          {people} {people === 1 ? "persona" : "personas"} · {formatPrice(total)}
        </span>
        <Button size="lg" onClick={start} disabled={pending}>
          {pending ? "Empezando…" : "Empezar"}
        </Button>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
