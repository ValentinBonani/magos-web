"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatPrice } from "@/lib/format";
import { formatMinutes } from "@/lib/play-tables";
import {
  createTable,
  createTurnType,
  deleteTable,
  deleteTurnType,
  updateTable,
  updateTurnType,
  type FormState,
} from "./actions";

// ---------- Mesas ----------

export function NewTableForm() {
  const [state, formAction, pending] = useActionState<FormState, FormData>(createTable, {});
  return (
    <form action={formAction} className="space-y-1 border-t pt-3">
      <div className="flex gap-2">
        <Input name="name" placeholder="Nueva mesa (ej.: Mesa 5)" required className="flex-1" />
        <Button type="submit" disabled={pending}>
          Agregar
        </Button>
      </div>
      {state.error && <p className="text-sm text-destructive">{state.error}</p>}
    </form>
  );
}

export function TableRow({ id, name }: { id: string; name: string }) {
  const [editing, setEditing] = useState(false);
  const [updateState, updateAction, updating] = useActionState<FormState, FormData>(
    async (prev, formData) => {
      const result = await updateTable(id, prev, formData);
      if (result.ok) setEditing(false);
      return result;
    },
    {},
  );
  const [deleteState, deleteAction, deleting] = useActionState<FormState>(
    deleteTable.bind(null, id),
    {},
  );
  const error = updateState.error ?? deleteState.error;

  return (
    <li className="space-y-1 py-2">
      {editing ? (
        <form action={updateAction} className="flex gap-2">
          <Input name="name" defaultValue={name} autoFocus required className="flex-1" />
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
          <Button size="xs" variant="ghost" onClick={() => setEditing(true)}>
            Renombrar
          </Button>
          <form
            action={deleteAction}
            onSubmit={(e) => {
              if (!confirm(`¿Borrar ${name}?`)) e.preventDefault();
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

// ---------- Tipos de turno ----------

function TurnTypeFields({ name, minutes, price }: { name?: string; minutes?: number; price?: number }) {
  return (
    <>
      <Input name="name" defaultValue={name} placeholder="Nombre (ej.: 2 horas)" required className="min-w-36 flex-1" />
      <div className="flex w-32 shrink-0 items-center gap-1">
        <Input
          name="minutes"
          type="number"
          min={1}
          max={1440}
          step={1}
          defaultValue={minutes}
          placeholder="120"
          aria-label="Duración en minutos"
          required
        />
        <span className="text-sm text-muted-foreground">min</span>
      </div>
      <div className="flex w-32 shrink-0 items-center gap-1">
        <span className="text-sm text-muted-foreground">$</span>
        <Input
          name="price"
          inputMode="numeric"
          defaultValue={price}
          placeholder="6000"
          aria-label="Precio por persona"
          required
        />
      </div>
    </>
  );
}

export function NewTurnTypeForm() {
  const [state, formAction, pending] = useActionState<FormState, FormData>(createTurnType, {});
  return (
    <form action={formAction} className="space-y-1 border-t pt-3">
      <div className="flex flex-wrap gap-2">
        <TurnTypeFields />
        <Button type="submit" disabled={pending}>
          Agregar
        </Button>
      </div>
      {state.error && <p className="text-sm text-destructive">{state.error}</p>}
    </form>
  );
}

export function TurnTypeRow({
  id,
  name,
  minutes,
  price,
}: {
  id: string;
  name: string;
  minutes: number;
  price: number;
}) {
  const [editing, setEditing] = useState(false);
  const [updateState, updateAction, updating] = useActionState<FormState, FormData>(
    async (prev, formData) => {
      const result = await updateTurnType(id, prev, formData);
      if (result.ok) setEditing(false);
      return result;
    },
    {},
  );
  const [deleteState, deleteAction, deleting] = useActionState<FormState>(
    deleteTurnType.bind(null, id),
    {},
  );
  const error = updateState.error ?? deleteState.error;

  return (
    <li className="space-y-1 py-2">
      {editing ? (
        <form action={updateAction} className="flex flex-wrap gap-2">
          <TurnTypeFields name={name} minutes={minutes} price={price} />
          <Button type="submit" size="sm" disabled={updating}>
            Guardar
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>
            Cancelar
          </Button>
        </form>
      ) : (
        <div className="flex items-center gap-2">
          <span className="flex-1">
            {name} <span className="text-sm text-muted-foreground">({formatMinutes(minutes)})</span>
          </span>
          <span className="w-24 text-right font-medium tabular-nums">{formatPrice(price)}</span>
          <Button size="xs" variant="ghost" onClick={() => setEditing(true)}>
            Editar
          </Button>
          <form
            action={deleteAction}
            onSubmit={(e) => {
              if (!confirm(`¿Borrar el turno "${name}"?`)) e.preventDefault();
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
