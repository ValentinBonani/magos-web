"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { COUNTER_PAYMENT_METHODS, type CounterPaymentMethod } from "@/db/schema";
import { formatPrice } from "@/lib/format";
import { COUNTER_PAYMENT_LABELS, splitPayment } from "@/lib/order-rules";
import { cn } from "@/lib/utils";
import { registerSale, type SaleResult } from "./actions";

type Product = { id: string; name: string; price: number; cost: number | null; stock: number; active: boolean };
type Consumable = { id: string; name: string; price: number };

// Lo que se puede vender: productos de la tienda (con stock) y consumibles (sin stock ni
// descuento). La clave distingue unos de otros.
type Sellable = {
  key: string;
  kind: "producto" | "consumible";
  id: string;
  name: string;
  price: number;
  cost: number | null; // solo se usa en los productos ("al costo")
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
  // Medios de pago elegidos, en orden. Con varios ("dividir el pago"), todos llevan monto
  // menos el último, que paga el resto.
  const [methods, setMethods] = useState<CounterPaymentMethod[]>([]);
  const [splitMode, setSplitMode] = useState(false);
  const [amounts, setAmounts] = useState<Partial<Record<CounterPaymentMethod, string>>>({});
  // Precio final editado a mano (null = el calculado). Se descarta al cambiar el ticket
  // o el medio de pago, para no cobrar un monto viejo.
  const [finalInput, setFinalInput] = useState<string | null>(null);
  // Al costo: un socio se lleva los productos al precio de adquisición, sin descuentos.
  const [atCost, setAtCost] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [result, setResult] = useState<SaleResult>({});
  const [pending, startTransition] = useTransition();
  const searchRef = useRef<HTMLInputElement>(null);

  const sellables: Sellable[] = [
    ...products.map((p) => ({ ...p, key: `p:${p.id}`, kind: "producto" as const })),
    ...consumables.map((c) => ({ ...c, key: `c:${c.id}`, kind: "consumible" as const, cost: null, stock: Infinity, active: true })),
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

  const unitPrice = (item: Sellable) => (atCost && item.kind === "producto" ? (item.cost ?? item.price) : item.price);
  const lineTotal = (l: { key: string; quantity: number }) => unitPrice(byKey.get(l.key)!) * l.quantity;
  const productLines = ticket.filter((l) => byKey.get(l.key)?.kind === "producto");
  const missingCost = atCost ? productLines.map((l) => byKey.get(l.key)!).filter((p) => p.cost === null) : [];
  const consumableLines = ticket.filter((l) => byKey.get(l.key)?.kind === "consumible");
  const subtotalOf = (lines: typeof ticket) => lines.reduce((sum, l) => sum + lineTotal(l), 0);
  const productsSubtotal = subtotalOf(productLines);
  const extras = subtotalOf(consumableLines);
  const subtotal = productsSubtotal + extras;
  // El descuento se aplica solo a los productos (los consumibles no llevan).
  const percentFor = (m: CounterPaymentMethod) =>
    productLines.length === 0 || atCost ? 0 : m === "efectivo" ? cashDiscount : m === "transferencia" ? transferDiscount : 0;
  const parseAmount = (v: string | undefined) => (v && v.replace(/\D/g, "") !== "" ? Number(v.replace(/\D/g, "")) : null);
  const parts = methods.map((m, i) => ({ method: m, amount: i < methods.length - 1 ? parseAmount(amounts[m]) : null }));
  const base = methods.length > 0 ? splitPayment(productsSubtotal, extras, parts, percentFor) : null;
  const computed = base && !("error" in base) ? base.computed : subtotal;
  const finalTotal = finalInput === null ? null : Number(finalInput.replace(/\D/g, "") || 0);
  const adjustment = finalTotal === null ? 0 : finalTotal - computed;
  const split = base && !("error" in base) ? splitPayment(productsSubtotal, extras, parts, percentFor, adjustment) : base;
  const splitError = split && "error" in split ? split.error : null;
  const charged = split && !("error" in split) ? split.parts : [];
  const toCharge = finalTotal ?? computed;
  // Campo de precio final vacío: no se puede registrar (sería una venta en $0).
  const finalMissing = finalInput !== null && finalInput.replace(/\D/g, "") === "";
  const ready = methods.length > 0 && ticket.length > 0 && !finalMissing && !splitError && missingCost.length === 0;

  function chooseMethod(m: CounterPaymentMethod) {
    setFinalInput(null);
    setResult({});
    if (!splitMode) setMethods([m]);
    else setMethods((current) => (current.includes(m) ? current.filter((x) => x !== m) : [...current, m]));
  }

  function submit() {
    if (!ready) return;
    startTransition(async () => {
      const r = await registerSale({
        lines: productLines.map((l) => ({ productId: byKey.get(l.key)!.id, quantity: l.quantity })),
        consumableLines: consumableLines.map((l) => ({ consumableId: byKey.get(l.key)!.id, quantity: l.quantity })),
        payments: parts,
        customerName,
        finalTotal,
        atCost,
      });
      setResult(r);
      if (r.sale) {
        setTicket([]);
        setMethods([]);
        setSplitMode(false);
        setAmounts({});
        setFinalInput(null);
        setAtCost(false);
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
                    {atCost && product.kind === "producto" && (
                      <span className={cn("ml-2 text-xs", product.cost === null ? "text-destructive" : "text-primary")}>
                        {product.cost === null ? "(sin costo cargado)" : "(al costo)"}
                      </span>
                    )}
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
                  <span className="w-24 text-right">{formatPrice(lineTotal(line))}</span>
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
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium">Medio de pago</p>
            <button
              type="button"
              onClick={() => {
                setSplitMode(!splitMode);
                setMethods((current) => current.slice(0, 1));
                setFinalInput(null);
              }}
              className="text-xs text-primary hover:underline"
            >
              {splitMode ? "Un solo medio" : "Pagar con varios medios"}
            </button>
          </div>
          <div className="grid gap-2">
            {COUNTER_PAYMENT_METHODS.map((m) => {
              const off = atCost ? 0 : m === "efectivo" ? cashDiscount : m === "transferencia" ? transferDiscount : 0;
              const position = methods.indexOf(m);
              const selected = position >= 0;
              const isRest = splitMode && selected && position === methods.length - 1 && methods.length > 1;
              return (
                <div
                  key={m}
                  className={cn(
                    "rounded-lg border text-sm transition-colors",
                    selected ? "border-primary bg-primary/10" : "hover:bg-muted/50",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => chooseMethod(m)}
                    className={cn("flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left", selected && "font-medium")}
                  >
                    <span className="flex items-center gap-2">
                      {splitMode && (
                        <span
                          className={cn(
                            "flex size-4 items-center justify-center rounded border text-[10px]",
                            selected && "border-primary bg-primary text-primary-foreground",
                          )}
                          aria-hidden="true"
                        >
                          {selected ? position + 1 : ""}
                        </span>
                      )}
                      {COUNTER_PAYMENT_LABELS[m]}
                    </span>
                    {off > 0 && <span className="text-xs font-normal text-muted-foreground">−{off}%</span>}
                  </button>
                  {splitMode && selected && methods.length > 1 && (
                    <div className="flex items-center gap-1 px-3 pb-2.5">
                      {isRest ? (
                        <p className="text-xs text-muted-foreground">
                          El resto:{" "}
                          <span className="font-medium text-foreground">
                            {formatPrice(charged.find((p) => p.method === m)?.amount ?? 0)}
                          </span>
                        </p>
                      ) : (
                        <>
                          <span className="text-muted-foreground">$</span>
                          <Input
                            value={amounts[m] ?? ""}
                            onChange={(e) => {
                              setAmounts((current) => ({ ...current, [m]: e.target.value }));
                              setFinalInput(null);
                            }}
                            inputMode="numeric"
                            placeholder="Cuánto paga con este medio"
                            aria-label={`Monto en ${COUNTER_PAYMENT_LABELS[m].toLowerCase()}`}
                            className="h-8 bg-background"
                          />
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {splitMode && (
            <p className="text-xs text-muted-foreground">
              Elegí los medios en orden: en todos ponés cuánto paga, menos en el último, que se calcula solo. Cada parte
              lleva el descuento de su medio.
            </p>
          )}
          <button
            type="button"
            aria-pressed={atCost}
            onClick={() => {
              setAtCost(!atCost);
              setFinalInput(null);
              setResult({});
            }}
            className={cn(
              "rounded-full border px-2.5 py-1 text-xs transition-colors",
              atCost ? "border-primary bg-primary/10 font-medium text-primary" : "text-muted-foreground hover:bg-muted/50",
            )}
          >
            {atCost ? "✓ Al costo (socios)" : "Dejar al costo (socios)"}
          </button>
          {missingCost.length > 0 && (
            <p className="text-xs text-destructive">
              Sin costo cargado: {missingCost.map((p) => p.name).join(", ")}. Cargalo en el producto o sacalo de la venta.
            </p>
          )}
        </div>

        <Input
          value={customerName}
          onChange={(e) => setCustomerName(e.target.value)}
          placeholder={atCost ? "Qué socio se lo lleva (opcional)" : "Cliente (opcional)"}
          maxLength={100}
        />

        <div className="space-y-1 border-t pt-3 text-sm">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span>{formatPrice(subtotal)}</span>
          </div>
          {charged
            .filter((p) => p.discountAmount > 0)
            .map((p) => (
              <div key={p.method} className="flex justify-between text-green-700 dark:text-green-400">
                <span>
                  Descuento{charged.length > 1 && ` ${COUNTER_PAYMENT_LABELS[p.method].toLowerCase()}`} {p.discountPercent}%
                  {consumableLines.length > 0 && " (productos)"}
                </span>
                <span>− {formatPrice(p.discountAmount)}</span>
              </div>
            ))}
          {adjustment !== 0 && (
            <div className="flex justify-between text-muted-foreground">
              <span>Calculado {formatPrice(computed)}</span>
              <span>
                {adjustment < 0 ? "−" : "+"} {formatPrice(Math.abs(adjustment))}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between gap-2 pt-1 text-lg font-semibold">
            <span>A cobrar</span>
            {methods.length > 0 && ticket.length > 0 ? (
              <div className="flex w-36 items-center gap-1">
                <span>$</span>
                <Input
                  value={finalInput ?? String(computed)}
                  onChange={(e) => setFinalInput(e.target.value)}
                  onFocus={(e) => e.target.select()}
                  inputMode="numeric"
                  aria-label="Precio final (editable)"
                  className="h-9 text-right text-lg font-semibold"
                />
              </div>
            ) : (
              <span>{formatPrice(computed)}</span>
            )}
          </div>
          {charged.length > 1 && (
            <ul className="space-y-0.5 pt-1 text-muted-foreground">
              {charged.map((p) => (
                <li key={p.method} className="flex justify-between">
                  <span>{COUNTER_PAYMENT_LABELS[p.method]}</span>
                  <span>{formatPrice(p.amount)}</span>
                </li>
              ))}
            </ul>
          )}
          {splitError && ticket.length > 0 && <p className="text-xs text-destructive">{splitError}</p>}
          {methods.length > 0 && ticket.length > 0 && (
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

        <Button size="lg" className="w-full" disabled={pending || !ready} onClick={submit}>
          {pending
            ? "Registrando…"
            : methods.length === 0 && ticket.length > 0
              ? "Elegí el medio de pago"
              : finalMissing
                ? "Poné el precio final"
                : missingCost.length > 0
                  ? "Falta el costo de un producto"
                  : splitError && ticket.length > 0
                  ? "Revisá los montos"
                  : `Registrar venta · ${formatPrice(toCharge)}`}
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
