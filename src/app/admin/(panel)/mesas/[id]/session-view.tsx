"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { COUNTER_PAYMENT_METHODS, type CounterPaymentMethod, type PaymentMethod } from "@/db/schema";
import { formatPrice } from "@/lib/format";
import { COUNTER_PAYMENT_LABELS } from "@/lib/order-rules";
import { formatDuration, formatTime } from "@/lib/play-tables";
import { cn } from "@/lib/utils";
import {
  addItem,
  addPayment,
  addPlayer,
  changePlayerTurn,
  closeSession,
  removePayment,
  removePlayer,
  renameSession,
  setItemQuantity,
  voidSession,
  type ActionResult,
} from "../actions";
import { EMPTY_GIFT_CARD, GiftCardCodeInput, type GiftCardEntry } from "../../gift-cards/code-input";
import { useNow } from "../clock";

type Turn = { id: string; name: string; minutes: number; price: number };
type Player = { id: string; turnTypeId: string | null; turnName: string; minutes: number; price: number; startedAt: number };
type Item = { id: string; name: string; unitPrice: number; quantity: number };
type Payment = { id: string; method: PaymentMethod; amount: number; createdAt: number };
type Totals = { turns: number; consumed: number; total: number; paid: number; pending: number };

// "6.000" o "$ 6000" -> 6000.
const toInt = (s: string) => Number(s.replace(/[^\d]/g, "") || 0);

export function SessionView({
  serverNow,
  session,
  players,
  items,
  payments,
  totals,
  turns,
  menu,
}: {
  serverNow: number;
  session: { id: string; name: string; startedAt: number };
  players: Player[];
  items: Item[];
  payments: Payment[];
  totals: Totals;
  turns: Turn[];
  menu: { id: string; name: string; price: number }[];
}) {
  const now = useNow(serverNow);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function act(fn: () => Promise<ActionResult>) {
    setError(undefined);
    startTransition(async () => {
      const r = await fn();
      if (r?.error) setError(r.error);
    });
  }

  return (
    <div className={cn("grid gap-6 lg:grid-cols-[1fr_22rem]", pending && "cursor-progress")}>
      <div className="space-y-6">
        <SessionHeader session={session} now={now} act={act} />
        {error && <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
        <PlayersSection sessionId={session.id} players={players} turns={turns} now={now} act={act} disabled={pending} />
        <ItemsSection sessionId={session.id} items={items} menu={menu} act={act} disabled={pending} />
      </div>
      <PaymentsAside sessionId={session.id} payments={payments} totals={totals} act={act} disabled={pending} />
    </div>
  );
}

type Act = (fn: () => Promise<ActionResult>) => void;

function SessionHeader({ session, now, act }: { session: { id: string; name: string; startedAt: number }; now: number; act: Act }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(session.name);

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      {editing ? (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setEditing(false);
            act(() => renameSession(session.id, name));
          }}
        >
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoFocus placeholder="Ej.: Juan +3" />
          <Button type="submit" size="sm">
            Guardar
          </Button>
        </form>
      ) : (
        <button type="button" onClick={() => setEditing(true)} className="text-lg font-medium hover:underline">
          {session.name || <span className="text-muted-foreground">Ponerle nombre</span>}
        </button>
      )}
      <span className="text-sm text-muted-foreground">
        Empezó {formatTime(session.startedAt)} · lleva {formatDuration(now - session.startedAt)}
      </span>
    </div>
  );
}

function PlayersSection({
  sessionId,
  players,
  turns,
  now,
  act,
  disabled,
}: {
  sessionId: string;
  players: Player[];
  turns: Turn[];
  now: number;
  act: Act;
  disabled: boolean;
}) {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-lg font-semibold">
          Personas <span className="text-muted-foreground">({players.length})</span>
        </h2>
        {turns.map((t) => (
          <Button key={t.id} variant="outline" size="sm" disabled={disabled} onClick={() => act(() => addPlayer(sessionId, t.id))}>
            + {t.name}
          </Button>
        ))}
      </div>
      {players.length === 0 ? (
        <p className="rounded-lg border border-dashed py-6 text-center text-sm text-muted-foreground">
          Sin personas: la mesa es solo para consumir. Sumá personas con los botones de arriba.
        </p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {players.map((p, index) => {
            const end = p.startedAt + p.minutes * 60_000;
            const over = end <= now;
            // Si el turno se borró o cambió, igual se muestra el que tiene la persona.
            const known = turns.some((t) => t.id === p.turnTypeId);
            return (
              <li key={p.id} className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm", over && "bg-red-600/10")}>
                <span className="w-20 font-medium">Persona {index + 1}</span>
                <select
                  value={known ? (p.turnTypeId ?? "") : ""}
                  disabled={disabled}
                  onChange={(e) => e.target.value && act(() => changePlayerTurn(p.id, e.target.value))}
                  className="h-8 rounded-lg border bg-background px-2"
                  aria-label={`Turno de la persona ${index + 1}`}
                >
                  {!known && <option value="">{p.turnName}</option>}
                  {turns.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
                <span className="text-muted-foreground">
                  {formatTime(p.startedAt)} a {formatTime(end)}
                </span>
                <span className={cn("font-medium", over ? "text-red-700 dark:text-red-400" : "text-muted-foreground")}>
                  {over ? `Pasado ${formatDuration(now - end)}` : `Quedan ${formatDuration(end - now)}`}
                </span>
                <span className="ml-auto w-20 text-right">{formatPrice(p.price)}</span>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => confirm(`¿Sacar a la persona ${index + 1}?`) && act(() => removePlayer(p.id))}
                  className="text-muted-foreground hover:text-destructive"
                  aria-label={`Sacar a la persona ${index + 1}`}
                >
                  ✕
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function normalize(text: string) {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

function ItemsSection({
  sessionId,
  items,
  menu,
  act,
  disabled,
}: {
  sessionId: string;
  items: Item[];
  menu: { id: string; name: string; price: number }[];
  act: Act;
  disabled: boolean;
}) {
  const [query, setQuery] = useState("");
  const words = normalize(query).split(/\s+/).filter(Boolean);
  const shown = words.length === 0 ? menu : menu.filter((c) => words.every((w) => normalize(c.name).includes(w)));

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">Consumos</h2>
      {menu.length === 0 ? (
        <p className="text-sm text-muted-foreground">No hay consumibles cargados (sección Consumibles).</p>
      ) : (
        <div className="space-y-2">
          {menu.length > 12 && (
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filtrar consumibles…" />
          )}
          <div className="flex flex-wrap gap-2">
            {shown.map((c) => (
              <Button key={c.id} variant="outline" disabled={disabled} onClick={() => act(() => addItem(sessionId, c.id))}>
                {c.name} <span className="text-muted-foreground">{formatPrice(c.price)}</span>
              </Button>
            ))}
          </div>
        </div>
      )}
      {items.length > 0 && (
        <ul className="divide-y rounded-lg border">
          {items.map((i) => (
            <li key={i.id} className="flex items-center gap-3 px-3 py-2 text-sm">
              <span className="flex-1">
                {i.name} <span className="text-muted-foreground">({formatPrice(i.unitPrice)} c/u)</span>
              </span>
              <div className="flex items-center gap-1">
                <Button variant="outline" size="icon-sm" disabled={disabled} onClick={() => act(() => setItemQuantity(i.id, i.quantity - 1))} aria-label={`Restar ${i.name}`}>
                  −
                </Button>
                <span className="w-6 text-center">{i.quantity}</span>
                <Button variant="outline" size="icon-sm" disabled={disabled} onClick={() => act(() => setItemQuantity(i.id, i.quantity + 1))} aria-label={`Sumar ${i.name}`}>
                  +
                </Button>
              </div>
              <span className="w-20 text-right">{formatPrice(i.unitPrice * i.quantity)}</span>
              <button
                type="button"
                disabled={disabled}
                onClick={() => act(() => setItemQuantity(i.id, 0))}
                className="text-muted-foreground hover:text-destructive"
                aria-label={`Quitar ${i.name}`}
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function PaymentsAside({
  sessionId,
  payments,
  totals,
  act,
  disabled,
}: {
  sessionId: string;
  payments: Payment[];
  totals: Totals;
  act: Act;
  disabled: boolean;
}) {
  const [method, setMethod] = useState<CounterPaymentMethod | null>(null);
  // Vacío = lo que falta.
  const [amount, setAmount] = useState("");
  const [giftCard, setGiftCard] = useState<GiftCardEntry>(EMPTY_GIFT_CARD);
  const cardBalance = method === "giftcard" ? (giftCard.check?.balance ?? 0) : Infinity;
  // Con gift card, vacío = lo que falta o todo el saldo, lo que sea menor.
  const suggested = Math.min(totals.pending, cardBalance);
  const value = amount.trim() === "" ? suggested : toInt(amount);
  const tooMuch = method === "giftcard" && cardBalance > 0 && value > cardBalance;

  function pay() {
    if (!method || value <= 0 || tooMuch) return;
    act(async () => {
      const r = await addPayment(sessionId, method, value, method === "giftcard" ? giftCard.code : "");
      if (!r.error) {
        setAmount("");
        setMethod(null);
        setGiftCard(EMPTY_GIFT_CARD);
      }
      return r;
    });
  }

  return (
    <aside className="h-fit space-y-4 rounded-xl border p-4">
      <div className="space-y-1 text-sm">
        <div className="flex justify-between">
          <span>Turnos</span>
          <span>{formatPrice(totals.turns)}</span>
        </div>
        <div className="flex justify-between">
          <span>Consumos</span>
          <span>{formatPrice(totals.consumed)}</span>
        </div>
        <div className="flex justify-between pt-1 text-lg font-semibold">
          <span>Total</span>
          <span>{formatPrice(totals.total)}</span>
        </div>
      </div>

      {payments.length > 0 && (
        <div className="space-y-1 border-t pt-3 text-sm">
          <p className="font-medium">Pagos</p>
          <ul className="space-y-1">
            {payments.map((p) => (
              <li key={p.id} className="flex items-center gap-2">
                <span className="text-muted-foreground">{formatTime(p.createdAt)}</span>
                <span className="flex-1">{COUNTER_PAYMENT_LABELS[p.method]}</span>
                <span>{formatPrice(p.amount)}</span>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => confirm("¿Borrar este pago?") && act(() => removePayment(p.id))}
                  className="text-muted-foreground hover:text-destructive"
                  aria-label="Borrar pago"
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
          <div className="flex justify-between pt-1">
            <span>Pagado</span>
            <span>{formatPrice(totals.paid)}</span>
          </div>
        </div>
      )}

      <div className="flex items-baseline justify-between border-t pt-3">
        <span className="font-medium">{totals.pending < 0 ? "Pagaron de más" : "Falta cobrar"}</span>
        <span className={cn("text-xl font-semibold", totals.pending < 0 && "text-destructive")}>
          {formatPrice(Math.abs(totals.pending))}
        </span>
      </div>

      {totals.pending > 0 && (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            {COUNTER_PAYMENT_METHODS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMethod(m)}
                className={cn(
                  "rounded-lg border px-2 py-2 text-sm transition-colors",
                  method === m ? "border-primary bg-primary/10 font-medium" : "hover:bg-muted/50",
                )}
              >
                {COUNTER_PAYMENT_LABELS[m]}
              </button>
            ))}
          </div>
          {method === "giftcard" && <GiftCardCodeInput value={giftCard} onChange={setGiftCard} />}
          <div className="flex gap-2">
            <div className="flex flex-1 items-center gap-1">
              <span className="text-sm text-muted-foreground">$</span>
              <Input
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                inputMode="numeric"
                placeholder={(suggested || totals.pending).toLocaleString("es-AR")}
                aria-label="Monto (vacío = todo lo que falta)"
              />
            </div>
            <Button onClick={pay} disabled={disabled || !method || value <= 0 || tooMuch}>
              Registrar pago
            </Button>
          </div>
          {tooMuch && <p className="text-xs text-destructive">A la gift card le quedan {formatPrice(cardBalance)}.</p>}
          <p className="text-xs text-muted-foreground">
            Vacío = todo lo que falta (con gift card, hasta donde alcance el saldo). Para un pago a cuenta (alguien que se va antes) o pagos
            con medios distintos, poné el monto de cada uno.
          </p>
        </div>
      )}

      <Button
        size="lg"
        className="w-full"
        disabled={disabled || totals.pending !== 0}
        onClick={() => act(() => closeSession(sessionId))}
      >
        {totals.pending > 0 ? "Liberar mesa (falta cobrar)" : "Liberar mesa"}
      </Button>

      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          const reason = prompt("¿Por qué se anula la mesa? (no cuenta en las ventas)");
          if (reason?.trim()) act(() => voidSession(sessionId, reason, "/admin/mesas"));
        }}
        className="w-full text-center text-sm text-muted-foreground hover:text-destructive hover:underline"
      >
        Anular mesa (se abrió por error)
      </button>
    </aside>
  );
}
