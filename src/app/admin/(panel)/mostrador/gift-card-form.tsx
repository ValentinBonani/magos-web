"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";

export type NewCard = { amount: number; buyerName: string; recipientName: string; recipientEmail: string; message: string };
export type GiftCardLimits = { amounts: number[]; min: number; max: number };

const EMPTY = { buyerName: "", recipientName: "", recipientEmail: "", message: "" };

// Vender una gift card: el monto (sugerido u otro) y, si quieren, los datos del regalo.
export function GiftCardForm({ limits, onAdd, onClose }: { limits: GiftCardLimits; onAdd: (card: NewCard) => void; onClose: () => void }) {
  const [amount, setAmount] = useState("");
  const [data, setData] = useState(EMPTY);
  const value = Number(amount.replace(/\D/g, "") || 0);
  const valid = value >= limits.min && value <= limits.max;
  const field = (key: keyof typeof EMPTY) => ({
    value: data[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setData({ ...data, [key]: e.target.value }),
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) onAdd({ amount: value, ...data });
      }}
      className="space-y-3 rounded-lg border p-3 text-sm"
    >
      <p className="font-medium">Vender una gift card</p>
      <div className="flex flex-wrap items-center gap-2">
        {limits.amounts.map((a) => (
          <button
            key={a}
            type="button"
            aria-pressed={value === a}
            onClick={() => setAmount(String(a))}
            className={cn(
              "rounded-lg border px-3 py-1.5 transition-colors",
              value === a ? "border-primary bg-primary/10 font-medium" : "hover:bg-muted/50",
            )}
          >
            {formatPrice(a)}
          </button>
        ))}
        <Input
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          inputMode="numeric"
          placeholder="Otro monto"
          aria-label="Monto de la gift card"
          className="w-32"
        />
      </div>
      {amount !== "" && !valid && (
        <p className="text-xs text-destructive">
          Tiene que ser de entre {formatPrice(limits.min)} y {formatPrice(limits.max)}.
        </p>
      )}
      <div className="grid gap-2 sm:grid-cols-2">
        <Input {...field("buyerName")} placeholder="De (opcional)" aria-label="De" maxLength={100} />
        <Input {...field("recipientName")} placeholder="Para (opcional)" aria-label="Para" maxLength={100} />
      </div>
      <Input
        {...field("recipientEmail")}
        type="email"
        placeholder="Email a donde mandarla (opcional)"
        aria-label="Email a donde mandarla"
        maxLength={200}
      />
      <Textarea {...field("message")} placeholder="Dedicatoria (opcional)" aria-label="Dedicatoria" maxLength={500} rows={2} />
      <p className="text-xs text-muted-foreground">
        Sin descuento por medio de pago. El código aparece al registrar la venta; si ponés un email, le llega en el momento.
      </p>
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={!valid}>
          Agregar a la venta
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onClose}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
