"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatPrice } from "@/lib/format";
import {
  createConsumable,
  deleteConsumable,
  updateConsumable,
  type ConsumableState,
} from "./actions";

function Fields({ name, price, cost }: { name?: string; price?: number; cost?: number | null }) {
  return (
    <>
      <Input name="name" defaultValue={name} placeholder="Nombre (ej.: Coca-Cola lata)" required className="min-w-44 flex-1" />
      <div className="flex w-32 shrink-0 items-center gap-1">
        <span className="text-sm text-muted-foreground">$</span>
        <Input name="price" inputMode="numeric" defaultValue={price} placeholder="Precio" aria-label="Precio de venta" required />
      </div>
      <div className="flex w-32 shrink-0 items-center gap-1">
        <span className="text-sm text-muted-foreground">$</span>
        <Input name="cost" inputMode="numeric" defaultValue={cost ?? undefined} placeholder="Costo" aria-label="Costo (opcional)" />
      </div>
    </>
  );
}

export function NewConsumableForm() {
  const [state, formAction, pending] = useActionState<ConsumableState, FormData>(createConsumable, {});
  return (
    <form action={formAction} className="space-y-1 border-t pt-3">
      <div className="flex flex-wrap gap-2">
        <Fields />
        <Button type="submit" disabled={pending}>
          Agregar
        </Button>
      </div>
      {state.error && <p className="text-sm text-destructive">{state.error}</p>}
    </form>
  );
}

export function ConsumableRow({
  id,
  name,
  price,
  cost,
}: {
  id: string;
  name: string;
  price: number;
  cost: number | null;
}) {
  const [editing, setEditing] = useState(false);
  const [updateState, updateAction, updating] = useActionState<ConsumableState, FormData>(
    async (prev, formData) => {
      const result = await updateConsumable(id, prev, formData);
      if (result.ok) setEditing(false);
      return result;
    },
    {},
  );
  const [deleteState, deleteAction, deleting] = useActionState<ConsumableState>(
    deleteConsumable.bind(null, id),
    {},
  );
  const error = updateState.error ?? deleteState.error;

  return (
    <li className="space-y-1 py-2">
      {editing ? (
        <form action={updateAction} className="flex flex-wrap gap-2">
          <Fields name={name} price={price} cost={cost} />
          <Button type="submit" size="sm" disabled={updating}>
            Guardar
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>
            Cancelar
          </Button>
        </form>
      ) : (
        <div className="flex items-center gap-2">
          <span className="flex-1">{name}</span>
          <span className="w-24 text-right font-medium tabular-nums">{formatPrice(price)}</span>
          <span className="w-24 text-right text-sm text-muted-foreground tabular-nums">
            {cost === null ? "sin costo" : formatPrice(cost)}
          </span>
          <Button size="xs" variant="ghost" onClick={() => setEditing(true)}>
            Editar
          </Button>
          <form
            action={deleteAction}
            onSubmit={(e) => {
              if (!confirm(`¿Borrar "${name}"?`)) e.preventDefault();
            }}
          >
            <Button type="submit" size="xs" variant="ghost" className="text-destructive" disabled={deleting}>
              Borrar
            </Button>
          </form>
        </div>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}
    </li>
  );
}
