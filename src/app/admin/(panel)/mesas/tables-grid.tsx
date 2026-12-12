"use client";

import Link from "next/link";
import { formatPrice } from "@/lib/format";
import { formatDuration, formatTime } from "@/lib/play-tables";
import { cn } from "@/lib/utils";
import { useNow } from "./clock";

type Card = {
  id: string;
  name: string;
  session?: {
    name: string;
    startedAt: number;
    total: number;
    pending: number;
    players: { startedAt: number; minutes: number }[];
  };
};

export function TablesGrid({ cards, serverNow }: { cards: Card[]; serverNow: number }) {
  const now = useNow(serverNow);

  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map((card) => {
        const s = card.session;
        const ends = s?.players.map((p) => p.startedAt + p.minutes * 60_000) ?? [];
        const overdue = ends.filter((end) => end <= now).length;
        const nextEnd = ends.filter((end) => end > now).sort((a, b) => a - b)[0];

        return (
          <li key={card.id}>
            <Link
              href={`/admin/mesas/${card.id}`}
              className={cn(
                "flex h-full min-h-40 flex-col gap-2 rounded-xl border-2 p-4 transition-colors",
                !s && "border-dashed hover:border-primary hover:bg-primary/5",
                s && overdue === 0 && "border-primary bg-primary/5 hover:bg-primary/10",
                s && overdue > 0 && "border-red-600 bg-red-600/10 hover:bg-red-600/15",
              )}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-lg font-semibold">{card.name}</span>
                <span
                  className={cn(
                    "text-xs font-medium uppercase",
                    !s && "text-muted-foreground",
                    s && overdue === 0 && "text-primary",
                    s && overdue > 0 && "text-red-700 dark:text-red-400",
                  )}
                >
                  {!s ? "Libre" : overdue > 0 ? "Tiempo cumplido" : "Ocupada"}
                </span>
              </div>

              {!s ? (
                <span className="mt-auto text-sm text-muted-foreground">Tocá para empezar</span>
              ) : (
                <>
                  {s.name && <span className="font-medium">{s.name}</span>}
                  <span className="text-sm text-muted-foreground">
                    {s.players.length} {s.players.length === 1 ? "persona" : "personas"} · desde{" "}
                    {formatTime(s.startedAt)} ({formatDuration(now - s.startedAt)})
                  </span>
                  {overdue > 0 ? (
                    <span className="text-sm font-medium text-red-700 dark:text-red-400">
                      {overdue === s.players.length
                        ? `Se ${s.players.length === 1 ? "le" : "les"} terminó el turno`
                        : `A ${overdue} ${overdue === 1 ? "persona se le" : "personas se les"} terminó el turno`}
                    </span>
                  ) : (
                    nextEnd && (
                      <span className="text-sm">
                        Próximo fin de turno: {formatTime(nextEnd)} (en {formatDuration(nextEnd - now)})
                      </span>
                    )
                  )}
                  <div className="mt-auto flex items-baseline justify-between border-t pt-2">
                    <span className="text-sm text-muted-foreground">
                      {s.pending < s.total ? `Falta ${formatPrice(s.pending)}` : "Total"}
                    </span>
                    <span className="text-lg font-semibold">{formatPrice(s.total)}</span>
                  </div>
                </>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
