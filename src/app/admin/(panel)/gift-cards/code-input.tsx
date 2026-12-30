"use client";

import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatPrice } from "@/lib/format";
import { checkGiftCard, type GiftCardCheck } from "./actions";

export type GiftCardEntry = { code: string; check: GiftCardCheck | null };
export const EMPTY_GIFT_CARD: GiftCardEntry = { code: "", check: null };

// Código de la gift card con que se paga (Mostrador y Mesas): se verifica antes de cobrar
// para ver el saldo. Cambiar el código obliga a verificarlo de nuevo.
export function GiftCardCodeInput({
  value,
  onChange,
}: {
  value: GiftCardEntry;
  onChange: (entry: GiftCardEntry) => void;
}) {
  const [pending, startTransition] = useTransition();

  function verify() {
    if (!value.code.trim()) return;
    startTransition(async () => onChange({ code: value.code, check: await checkGiftCard(value.code) }));
  }

  return (
    <div className="space-y-1">
      <div className="flex gap-2">
        <Input
          value={value.code}
          onChange={(e) => onChange({ code: e.target.value, check: null })}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              verify();
            }
          }}
          disabled={pending}
          placeholder="ABCD-EFGH-JKMN"
          aria-label="Código de la gift card"
          autoComplete="off"
          maxLength={40}
          className="h-8 bg-background font-mono uppercase placeholder:normal-case"
        />
        <Button type="button" variant="outline" size="sm" onClick={verify} disabled={pending || !value.code.trim()}>
          {pending ? "Buscando…" : "Ver saldo"}
        </Button>
      </div>
      {value.check?.error && <p className="text-xs text-destructive">{value.check.error}</p>}
      {value.check?.balance != null && (
        <p className="text-xs text-green-700 dark:text-green-400">Saldo: {formatPrice(value.check.balance)}</p>
      )}
    </div>
  );
}
