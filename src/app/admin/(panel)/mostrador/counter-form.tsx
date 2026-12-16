"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { COUNTER_PAYMENT_METHODS, type CounterPaymentMethod } from "@/db/schema";
import { formatPrice } from "@/lib/format";
import { computeTotals, COUNTER_PAYMENT_LABELS } from "@/lib/order-rules";
import { cn } from "@/lib/utils";
import { registerSale, type SaleResult } from "./actions";

type Product = { id: string; name: string; price: number; stock: number; active: boolean };
type Consumable = { id: string; name: string; price: number };

// Lo que se puede vender: productos de la tienda (con stock) y consumibles (sin stock ni
// descuento). La clave distingue unos de otros.
type Sellable = {
  key: string;
  kind: "producto" | "consumible";
  id: string;
  name: string;
  price: number;
  stock: number; // Infinity en los consumibles
  active: boolean;
};

// Sin acentos ni mayúsculas, para buscar "catan" y encontrar "Catán".
function normalize(text: string) {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

const MAX_RESULTS = 8;

export function CounterForm({
  products,
  consumables,
  transferDiscount,
  cashDiscount,
}: {
  products: Product[];
  consumables: Consumable[];
  transferDiscount: number;
  cashDiscount: number;
}) {
  const [query, setQuery] = useState("");
  const [ticket, setTicket] = useState<{ key: string; quantity: number }[]>([]);
  const [method, setMethod] = useState<CounterPaymentMethod | null>(null);
  // Precio final editado a mano (null = el calculado). Se descarta al cambiar el ticket
  // o el medio de pago, para no cobrar un monto viejo.
  const [finalInput, setFinalInput] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [result, setResult] = useState<SaleResult>({});
  const [pending, startTransition] = useTransition();
  const searchRef = useRef<HTMLInputElement>(null);

  const sellables: Sellable[] = [
    ...products.map((p) => ({ ...p, key: `p:${p.id}`, kind: "producto" as const })),
    ...consumables.map((c) => ({ ...c, key: `c:${c.id}`, kind: "consumible" as const, stock: Infinity, active: true })),
  ];
  const byKey = new Map(sellables.map((p) => [p.key, p]));
  const inTicket = (key: string) => ticket.find((l) => l.key === key)?.quantity ?? 0;

  const words = normalize(query).split(/\s+/).filter(Boolean);
  const matches =
    words.length === 0
      ? []
      : sellables.filter((p) => words.every((w) => normalize(p.name).includes(w))).slice(0, MAX_RESULTS);

  function add(item: Sellable) {
    if (inTicket(item.key) >= item.stock) return;
    setResult({});
    setFinalInput(null);
    setTicket((current) =>
      current.some((l) => l.key === item.key)
        ? current.map((l) => (l.key === item.key ? { ...l, quantity: l.quantity + 1 } : l))
        : [...current, { key: item.key, quantity: 1 }],
    );
    setQuery("");
    searchRef.current?.focus();
  }

  function setQuantity(key: string, quantity: number) {
    setFinalInput(null);
    setTicket((current) =>
      quantity <= 0 ? current.filter((l) => l.key !== key) : current.map((l) => (l.key === key ? { ...l, quantity } : l)),
    );
  }

  const lineTotal = (l: { key: string; quantity: number }) => (byKey.get(l.key)?.price ?? 0) * l.quantity;
  const productLines = ticket.filter((l) => byKey.get(l.key)?.kind === "producto");
  const consumableLines = ticket.filter((l) => byKey.get(l.key)?.kind === "consumible");
  const percent = method === "efectivo" ? cashDiscount : method === "transferencia" ? transferDiscount : 0;
  // El descuento se aplica solo a los productos (los consumibles no llevan).
  const productTotals = computeTotals(productLines.reduce((sum, l) => sum + lineTotal(l), 0), percent);
  const extras = consumableLines.reduce((sum, l) => sum + lineTotal(l), 0);
  const totals = {
    subtotal: productTotals.subtotal + extras,
    discountPercent: productTotals.discountPercent,
    discountAmount: productTotals.discountAmount,
    total: productTotals.total + extras,
  };
  const finalTotal = finalInput === null ? null : Number(finalInput.replace(/\D/g, "") || 0);
  const adjustment = finalTotal === null ? 0 : finalTotal - totals.total;
  const toCharge = finalTotal ?? totals.total;
  // Campo de precio final vacío: no se puede registrar (sería una venta en $0).
  const finalMissing = finalInput !== null && finalInput.replace(/\D/g, "") === "";

  function submit() {
    if (!method || ticket.length === 0 || finalMissing) return;
    startTransition(async () => {
      const r = await registerSale({
        lines: productLines.map((l) => ({ productId: byKey.get(l.key)!.id, quantity: l.quantity })),
        consumableLines: consumableLines.map((l) => ({ consumableId: byKey.get(l.key)!.id, quantity: l.quantity })),
        paymentMethod: method,
        customerName,
        finalTotal,
      });
      setResult(r);
      if (r.sale) {
        setTicket([]);
        setMethod(null);
        setFinalInput(null);
        setCustomerName("");
        searchRef.current?.focus();
      }
    });
  }

  return (
    <div className="grid gap-6 md:grid-cols-[1fr_20rem]">
      <div className="space-y-4">
        <div className="relative">
          <Input
            ref={searchRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              // Enter agrega el primer resultado con stock.
              if (e.key === "Enter") {
                e.preventDefault();
                const first = matches.find((p) => inTicket(p.key) < p.stock);
                if (first) add(first);
              }
              if (e.key === "Escape") setQuery("");
            }}
            placeholder="Buscar producto o consumible por nombre…"
            autoFocus
            className="h-11 text-base"
          />
          {words.length > 0 && (
            <ul className="absolute inset-x-0 top-full z-10 mt-1 divide-y rounded-lg border bg-background shadow-lg">
              {matches.length === 0 && <li className="px-3 py-2 text-sm text-muted-foreground">Sin resultados.</li>}
              {matches.map((p) => {
                const left = p.stock - inTicket(p.key);
                return (
                  <li key={p.key}>
                    <button
                      type="button"
                      onClick={() => add(p)}
                      disabled={left <= 0}
                      className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-muted/50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <span className="flex-1">
                        {p.name}
                        {!p.active && <span className="ml-2 text-xs text-muted-foreground">(oculto en la web)</span>}
                      </span>
                      <span className="text-muted-foreground">
                        {p.kind === "consumible" ? "consumible" : left <= 0 ? "sin stock" : `stock ${left}`}
                      </span>
                      <span className="w-24 text-right font-medium">{formatPrice(p.price)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {ticket.length === 0 ? (
          <p className="rounded-lg border border-dashed py-10 text-center text-sm text-muted-foreground">
            Buscá los productos y tocá Enter (o hacé clic) para agregarlos.
          </p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {ticket.map((line) => {
              const product = byKey.get(line.key)!;
              return (
                <li key={line.key} className="flex items-center gap-3 px-3 py-2 text-sm">
                  <span className="flex-1">
                    {product.name}
                    {product.kind === "consumible" && (
                      <span className="ml-2 text-xs text-muted-foreground">(consumible, sin descuento)</span>
                    )}
                  </span>
                  <div className="flex items-center gap-1">
                    <Button variant="outline" size="icon-sm" onClick={() => setQuantity(line.key, line.quantity - 1)} aria-label="Restar">
                      −
                    </Button>
                    <span className="w-6 text-center">{line.quantity}</span>
                    <Button
                      variant="outline"
                      size="icon-sm"
                      onClick={() => setQuantity(line.key, line.quantity + 1)}
                      disabled={line.quantity >= product.stock}
                      aria-label="Sumar"
                    >
                      +
                    </Button>
                  </div>
                  <span className="w-24 text-right">{formatPrice(product.price * line.quantity)}</span>
                  <button
                    type="button"
                    onClick={() => setQuantity(line.key, 0)}
                    className="text-muted-foreground hover:text-destructive"
                    aria-label="Quitar"
                  >
                    ✕
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <aside className="h-fit space-y-4 rounded-xl border p-4">
        <div className="space-y-2">
          <p className="text-sm font-medium">Medio de pago</p>
          <div className="grid gap-2">
            {COUNTER_PAYMENT_METHODS.map((m) => {
              const off = m === "efectivo" ? cashDiscount : m === "transferencia" ? transferDiscount : 0;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setMethod(m);
                    setFinalInput(null);
                  }}
                  className={cn(
                    "flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-left text-sm transition-colors",
                    method === m ? "border-primary bg-primary/10 font-medium" : "hover:bg-muted/50",
                  )}
                >
                  <span>{COUNTER_PAYMENT_LABELS[m]}</span>
                  {off > 0 && <span className="text-xs text-muted-foreground">−{off}%</span>}
                </button>
              );
            })}
          </div>
        </div>

        <Input
          value={customerName}
          onChange={(e) => setCustomerName(e.target.value)}
          placeholder="Cliente (opcional)"
          maxLength={100}
        />

        <div className="space-y-1 border-t pt-3 text-sm">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span>{formatPrice(totals.subtotal)}</span>
          </div>
          {totals.discountAmount > 0 && (
            <div className="flex justify-between text-green-700 dark:text-green-400">
              <span>
                Descuento {totals.discountPercent}%{consumableLines.length > 0 && " (productos)"}
              </span>
              <span>− {formatPrice(totals.discountAmount)}</span>
            </div>
          )}
          {adjustment !== 0 && (
            <div className="flex justify-between text-muted-foreground">
              <span>Calculado {formatPrice(totals.total)}</span>
              <span>
                {adjustment < 0 ? "−" : "+"} {formatPrice(Math.abs(adjustment))}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between gap-2 pt-1 text-lg font-semibold">
            <span>A cobrar</span>
            {method && ticket.length > 0 ? (
              <div className="flex w-36 items-center gap-1">
                <span>$</span>
                <Input
                  value={finalInput ?? String(totals.total)}
                  onChange={(e) => setFinalInput(e.target.value)}
                  onFocus={(e) => e.target.select()}
                  inputMode="numeric"
                  aria-label="Precio final (editable)"
                  className="h-9 text-right text-lg font-semibold"
                />
              </div>
            ) : (
              <span>{formatPrice(totals.total)}</span>
            )}
          </div>
          {method && ticket.length > 0 && (
            <p className="text-xs text-muted-foreground">
              {adjustment === 0 ? (
                "Podés cambiar el precio final (redondeo, precio especial)."
              ) : (
                <button type="button" onClick={() => setFinalInput(null)} className="underline">
                  Volver al precio calculado
                </button>
              )}
            </p>
          )}
        </div>

        <Button size="lg" className="w-full" disabled={pending || !method || ticket.length === 0 || finalMissing} onClick={submit}>
          {pending ? "Registrando…" : !method && ticket.length > 0 ? "Elegí el medio de pago" : finalMissing ? "Poné el precio final" : `Registrar venta · ${formatPrice(toCharge)}`}
        </Button>

        {result.error && <p className="text-sm text-destructive">{result.error}</p>}
        {result.sale && (
          <p className="text-sm text-green-700 dark:text-green-400">
            Venta{" "}
            <Link href={`/admin/pedidos/${result.sale.id}`} className="underline">
              #{result.sale.number}
            </Link>{" "}
            registrada: {formatPrice(result.sale.total)}.
          </p>
        )}
      </aside>
    </div>
  );
}
