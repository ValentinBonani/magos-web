"use client";

import { useActionState, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { addMovement, closeShift, deleteMovement, openShift, type CashState } from "./actions";

export type AccountOption = { id: string; name: string; kind: "socio" | "banco" };

const selectClass = "h-8 rounded-lg border border-input bg-background px-2 text-sm";

export function OpenShiftForm({ suggested }: { suggested: number | null }) {
  const [state, formAction, pending] = useActionState<CashState, FormData>(openShift, {});
  return (
    <form action={formAction} className="max-w-md space-y-3 rounded-xl border p-5">
      <h2 className="text-lg font-semibold">Abrir caja</h2>
      <div className="space-y-1">
        <label htmlFor="open-amount" className="text-sm font-medium">
          Efectivo inicial (contalo)
        </label>
        <div className="flex items-center gap-1">
          <span className="text-muted-foreground">$</span>
          <Input
            id="open-amount"
            name="amount"
            inputMode="numeric"
            defaultValue={suggested ?? ""}
            placeholder="0"
            required
            autoFocus
            onFocus={(e) => e.target.select()}
            className="h-10 text-lg"
          />
        </div>
        {suggested !== null && (
          <p className="text-xs text-muted-foreground">
            Propuesto: lo contado en el último cierre ({formatPrice(suggested)}). Cambialo si sacaste o pusiste plata.
          </p>
        )}
      </div>
      <Input name="note" placeholder="Nota (opcional)" maxLength={300} />
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Abriendo…" : "Abrir caja"}
      </Button>
      {state.error && <p className="text-sm text-destructive">{state.error}</p>}
    </form>
  );
}

export function MovementForm({ shiftId, accounts }: { shiftId: string; accounts: AccountOption[] }) {
  const [kind, setKind] = useState<"retiro" | "ingreso">("retiro");
  const [formKey, setFormKey] = useState(0);
  const [state, formAction, pending] = useActionState<CashState, FormData>(async (prev, formData) => {
    const result = await addMovement(shiftId, prev, formData);
    if (result.ok) setFormKey((k) => k + 1);
    return result;
  }, {});

  return (
    <form key={formKey} action={formAction} className="space-y-2">
      <input type="hidden" name="kind" value={kind} />
      <div className="flex flex-wrap gap-2">
        <div className="flex overflow-hidden rounded-lg border">
          {(["retiro", "ingreso"] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKind(k)}
              className={cn("px-3 py-1.5 text-sm", kind === k ? "bg-primary text-primary-foreground" : "hover:bg-muted")}
            >
              {k === "retiro" ? "Retiro" : "Ingreso"}
            </button>
          ))}
        </div>
        <div className="flex w-32 items-center gap-1">
          <span className="text-sm text-muted-foreground">$</span>
          <Input name="amount" inputMode="numeric" placeholder="Monto" required aria-label="Monto" />
        </div>
        <Input
          name="reason"
          placeholder={kind === "retiro" ? "Motivo (ej.: pago a proveedor)" : "Motivo (ej.: cambio)"}
          required
          maxLength={200}
          className="min-w-48 flex-1"
        />
        <select
          name="accountId"
          defaultValue=""
          className={selectClass}
          aria-label={kind === "retiro" ? "Quién se lo lleva" : "Quién lo pone"}
        >
          <option value="">{kind === "retiro" ? "Se lo lleva: nadie" : "Lo pone: nadie"}</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {kind === "retiro" ? "Se lo lleva" : "Lo pone"}: {a.kind === "banco" ? `${a.name} (banco)` : a.name}
            </option>
          ))}
        </select>
        <Button type="submit" variant="outline" disabled={pending}>
          Cargar
        </Button>
      </div>
      {state.error && <p className="text-sm text-destructive">{state.error}</p>}
    </form>
  );
}

export function DeleteMovementButton({ id }: { id: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <button
      type="button"
      disabled={pending}
      title={error}
      onClick={() => {
        if (!confirm("¿Borrar este movimiento?")) return;
        startTransition(async () => {
          const r = await deleteMovement(id);
          if (r.error) setError(r.error);
        });
      }}
      className={cn("text-muted-foreground hover:text-destructive", error && "text-destructive")}
      aria-label="Borrar movimiento"
    >
      ✕
    </button>
  );
}

export function CloseShiftForm({
  shiftId,
  expected,
  accounts,
}: {
  shiftId: string;
  expected: number;
  accounts: AccountOption[];
}) {
  const [counted, setCounted] = useState("");
  const [taken, setTaken] = useState("");
  const takenValue = taken.replace(/\D/g, "") === "" ? 0 : Number(taken.replace(/\D/g, ""));
  const [state, formAction, pending] = useActionState<CashState, FormData>(closeShift.bind(null, shiftId), {});
  const value = counted.replace(/\D/g, "") === "" ? null : Number(counted.replace(/\D/g, ""));
  const difference = value === null ? null : value - expected;

  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (difference !== null && difference !== 0) {
          const text = difference > 0 ? `sobran ${formatPrice(difference)}` : `faltan ${formatPrice(-difference)}`;
          if (!confirm(`Según el sistema ${text}. ¿Cerrar la caja igual?`)) e.preventDefault();
        }
      }}
      className="space-y-3"
    >
      <div className="space-y-1">
        <label htmlFor="counted" className="text-sm font-medium">
          Efectivo contado
        </label>
        <div className="flex items-center gap-1">
          <span className="text-muted-foreground">$</span>
          <Input
            id="counted"
            name="counted"
            value={counted}
            onChange={(e) => setCounted(e.target.value)}
            inputMode="numeric"
            placeholder={String(expected)}
            required
            className="h-10 text-lg"
          />
        </div>
        {difference !== null && (
          <p
            className={cn(
              "text-sm font-medium",
              difference === 0 && "text-green-700 dark:text-green-400",
              difference > 0 && "text-amber-700 dark:text-amber-400",
              difference < 0 && "text-destructive",
            )}
          >
            {difference === 0
              ? "Coincide con lo que debería haber."
              : difference > 0
                ? `Sobran ${formatPrice(difference)}.`
                : `Faltan ${formatPrice(-difference)}.`}
          </p>
        )}
      </div>
      <div className="space-y-1">
        <p className="text-sm font-medium">¿Alguien se lleva efectivo?</p>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex w-32 items-center gap-1">
            <span className="text-sm text-muted-foreground">$</span>
            <Input
              name="takenAmount"
              value={taken}
              onChange={(e) => setTaken(e.target.value)}
              inputMode="numeric"
              placeholder="0"
              aria-label="Monto que se lleva"
            />
          </div>
          <select name="takenAccountId" defaultValue="" className={selectClass} aria-label="Quién se lo lleva">
            <option value="">Quién…</option>
            {accounts
              .filter((a) => a.kind === "socio")
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
          </select>
        </div>
        {value !== null && takenValue > 0 && (
          <p className={cn("text-xs", takenValue > value ? "text-destructive" : "text-muted-foreground")}>
            {takenValue > value
              ? "No se puede llevar más de lo contado."
              : `Queda en la caja para el próximo turno: ${formatPrice(value - takenValue)}.`}
          </p>
        )}
      </div>
      <Input name="note" placeholder="Nota (opcional, ej.: por qué falta plata)" maxLength={300} />
      <Button
        type="submit"
        size="lg"
        variant="destructive"
        disabled={pending || value === null || (value !== null && takenValue > value)}
      >
        {pending ? "Cerrando…" : "Cerrar caja"}
      </Button>
      {state.error && <p className="text-sm text-destructive">{state.error}</p>}
    </form>
  );
}
