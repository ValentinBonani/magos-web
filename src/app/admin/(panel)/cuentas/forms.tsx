"use client";

import { useActionState, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ExpenseCategory, FundMovementKind } from "@/db/schema";
import { cn } from "@/lib/utils";
import { addFundMovement, deleteFundMovement, setOpeningBalance, type FundsState } from "./actions";

export type AccountOption = { id: string; name: string; kind: "socio" | "banco" };

const selectClass = "h-9 rounded-lg border border-input bg-background px-2 text-sm";

const KINDS: { kind: FundMovementKind; label: string }[] = [
  { kind: "gasto", label: "Gasto" },
  { kind: "traspaso", label: "Traspaso" },
  { kind: "retiro_ganancia", label: "Retiro de ganancia" },
  { kind: "ajuste", label: "Ajuste" },
];

function Toggle<T extends string>({
  options,
  value,
  onChange,
  compact,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  // Al lado de un campo: no se parte en dos líneas y tiene su misma altura.
  compact?: boolean;
}) {
  return (
    <div className={cn("flex w-fit overflow-hidden rounded-lg border", compact ? "h-9 shrink-0" : "flex-wrap")}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cn(
            "px-3 text-sm whitespace-nowrap",
            compact ? "h-full" : "py-1.5",
            value === o.value ? "bg-primary text-primary-foreground" : "hover:bg-muted",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function AccountSelect({ name, label, accounts, defaultValue }: { name: string; label: string; accounts: AccountOption[]; defaultValue?: string }) {
  return (
    <label className="space-y-1 text-sm">
      <span className="block font-medium">{label}</span>
      <select name={name} required defaultValue={defaultValue ?? ""} className={cn(selectClass, "w-full")}>
        <option value="" disabled>
          Elegí…
        </option>
        {accounts.map((a) => (
          <option key={a.id} value={a.id}>
            {a.kind === "banco" ? `${a.name} (banco)` : a.name}
          </option>
        ))}
      </select>
    </label>
  );
}

export function FundMovementForm({
  accounts,
  categories,
  today,
}: {
  accounts: AccountOption[];
  categories: { value: ExpenseCategory; label: string }[];
  today: string;
}) {
  const [kind, setKind] = useState<FundMovementKind>("gasto");
  const [sign, setSign] = useState<"+" | "-">("-");
  const [formKey, setFormKey] = useState(0);
  const [state, formAction, pending] = useActionState<FundsState, FormData>(async (prev, formData) => {
    const result = await addFundMovement(prev, formData);
    if (result.ok) setFormKey((k) => k + 1);
    return result;
  }, {});
  const socios = accounts.filter((a) => a.kind === "socio");

  return (
    <form key={formKey} action={formAction} className="space-y-3 rounded-xl border p-4">
      <h2 className="text-lg font-semibold">Cargar movimiento</h2>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="sign" value={sign} />
      <Toggle options={KINDS.map((k) => ({ value: k.kind, label: k.label }))} value={kind} onChange={setKind} />
      <p className="text-xs text-muted-foreground">
        {kind === "gasto" && "Algo que se pagó con plata de Magos: resta de la cuenta que lo pagó."}
        {kind === "traspaso" && "Plata que pasa de una cuenta a otra (por ejemplo, un socio deposita en el banco)."}
        {kind === "retiro_ganancia" && "Un socio se queda con plata como ganancia: sale de la cuenta y deja de ser de Magos."}
        {kind === "ajuste" && "Para corregir un saldo (comisiones de la tarjeta, diferencias, etc.)."}
      </p>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm">
          <span className="block font-medium">Monto</span>
          <div className="flex items-center gap-2">
            {kind === "ajuste" && (
              <Toggle
                options={[
                  { value: "+", label: "Suma" },
                  { value: "-", label: "Resta" },
                ]}
                value={sign}
                onChange={setSign}
                compact
              />
            )}
            <span className="text-muted-foreground">$</span>
            <Input name="amount" inputMode="numeric" placeholder="0" required className="h-9 min-w-0" />
          </div>
        </label>
        <label className="space-y-1 text-sm">
          <span className="block font-medium">Fecha</span>
          <Input type="date" name="date" defaultValue={today} max={today} required className="h-9" />
        </label>

        {kind === "gasto" && (
          <>
            <AccountSelect name="accountId" label="Lo pagó" accounts={accounts} />
            <label className="space-y-1 text-sm">
              <span className="block font-medium">Categoría</span>
              <select name="category" required defaultValue="" className={cn(selectClass, "w-full")}>
                <option value="" disabled>
                  Elegí…
                </option>
                {categories.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        {kind === "traspaso" && (
          <>
            <AccountSelect name="accountId" label="Sale de" accounts={accounts} />
            <AccountSelect name="toAccountId" label="Va a" accounts={accounts} />
          </>
        )}
        {kind === "retiro_ganancia" && <AccountSelect name="accountId" label="Quién se lo queda" accounts={socios} />}
        {kind === "ajuste" && <AccountSelect name="accountId" label="Cuenta" accounts={accounts} />}
      </div>

      <Input
        name="description"
        maxLength={200}
        required={kind === "gasto" || kind === "ajuste"}
        placeholder={
          kind === "gasto"
            ? "Descripción (ej.: pedido a la editorial)"
            : kind === "ajuste"
              ? "Motivo (ej.: comisión de la tarjeta)"
              : "Descripción (opcional)"
        }
      />
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Guardando…" : "Guardar"}
        </Button>
        {state.ok && <p className="text-sm text-green-700 dark:text-green-400">Listo.</p>}
        {state.error && <p className="text-sm text-destructive">{state.error}</p>}
      </div>
    </form>
  );
}

export function DeleteFundMovementButton({ id }: { id: string }) {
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
          const r = await deleteFundMovement(id);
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

export function SetBalanceForm({ accountId, current }: { accountId: string; current: number }) {
  const [sign, setSign] = useState<"+" | "-">(current < 0 ? "-" : "+");
  const [state, formAction, pending] = useActionState<FundsState, FormData>(setOpeningBalance.bind(null, accountId), {});
  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (!confirm("El saldo pasa a ser este monto desde ahora, y lo anterior deja de contar. ¿Seguir?")) e.preventDefault();
      }}
      className="space-y-2"
    >
      <p className="text-sm font-medium">Fijar el saldo real de hoy</p>
      <input type="hidden" name="sign" value={sign} />
      <div className="flex flex-wrap items-center gap-2">
        <Toggle
          options={[
            { value: "+", label: "+" },
            { value: "-", label: "−" },
          ]}
          value={sign}
          onChange={setSign}
          compact
        />
        <span className="text-muted-foreground">$</span>
        <Input name="balance" inputMode="numeric" placeholder={String(Math.abs(current))} required className="h-9 w-36" />
        <Button type="submit" variant="outline" disabled={pending}>
          Fijar saldo
        </Button>
      </div>
      {state.ok && <p className="text-sm text-green-700 dark:text-green-400">Saldo actualizado.</p>}
      {state.error && <p className="text-sm text-destructive">{state.error}</p>}
    </form>
  );
}
