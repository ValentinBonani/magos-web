"use client";

import { Minus, Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { MAX_STOCK, setPendingStock, useStockChanges } from "./stock-changes";

type Props = { id: string; name: string; stock: number; lowStockThreshold: number };

// Stock editable en la lista. No guarda: deja el cambio pendiente (ver StockSaveBar).
export function StockCell({ id, name, stock, lowStockThreshold }: Props) {
  const change = useStockChanges()[id];
  // Lo que se está escribiendo; permite dejar el campo vacío un momento.
  const [draft, setDraft] = useState<string | null>(null);
  const value = Math.min(MAX_STOCK, Math.max(0, stock + (change?.delta ?? 0)));
  const changed = value !== stock;

  const set = (target: number) => setPendingStock(id, name, stock, target);

  return (
    <div className="inline-flex flex-col items-center gap-0.5">
      <div className="flex items-center gap-1">
        <Button
          variant="outline"
          size="icon-sm"
          disabled={value === 0}
          onClick={() => set(value - 1)}
          aria-label={`Restar 1 al stock de ${name}`}
        >
          <Minus />
        </Button>
        <Input
          inputMode="numeric"
          autoComplete="off"
          value={draft ?? String(value)}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, "").slice(0, 6);
            setDraft(digits);
            if (digits !== "") set(Number(digits));
          }}
          onBlur={() => setDraft(null)}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          aria-label={`Stock de ${name}`}
          className={cn(
            "h-7 w-14 px-1 text-center",
            value === 0
              ? "text-destructive"
              : value <= lowStockThreshold && "font-medium text-amber-600 dark:text-amber-400",
            changed && "border-primary bg-primary/10 font-semibold dark:bg-primary/20",
          )}
        />
        <Button
          variant="outline"
          size="icon-sm"
          disabled={value === MAX_STOCK}
          onClick={() => set(value + 1)}
          aria-label={`Sumar 1 al stock de ${name}`}
        >
          <Plus />
        </Button>
      </div>
      {changed ? (
        <span className="text-xs text-muted-foreground">antes: {stock}</span>
      ) : (
        stock === 0 && <span className="text-xs text-destructive">Agotado</span>
      )}
    </div>
  );
}
