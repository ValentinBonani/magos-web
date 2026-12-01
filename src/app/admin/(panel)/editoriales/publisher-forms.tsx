"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  createPublisher,
  deletePublisher,
  updatePublisher,
  type PublisherState,
} from "./actions";

function MarginInput({ defaultValue }: { defaultValue?: number }) {
  return (
    <div className="flex w-28 shrink-0 items-center gap-1">
      <Input
        name="marginPercent"
        type="number"
        min={0}
        max={1000}
        step={1}
        defaultValue={defaultValue}
        placeholder="30"
        aria-label="% de ganancia"
        required
      />
      <span className="text-sm text-muted-foreground">%</span>
    </div>
  );
}

export function NewPublisherForm() {
  // React vacía el formulario solo después de enviarlo.
  const [state, formAction, pending] = useActionState<PublisherState, FormData>(
    createPublisher,
    {},
  );

  return (
    <form action={formAction} className="space-y-1 border-t pt-3">
      <div className="flex flex-wrap gap-2">
        <Input name="name" placeholder="Nueva editorial" required className="min-w-40 flex-1" />
        <MarginInput />
        <Button type="submit" disabled={pending}>
          Agregar
        </Button>
      </div>
      {state.error && <p className="text-sm text-destructive">{state.error}</p>}
    </form>
  );
}

export function PublisherRow({
  id,
  name,
  marginPercent,
  productCount,
}: {
  id: string;
  name: string;
  marginPercent: number;
  productCount: number;
}) {
  const [editing, setEditing] = useState(false);
  const [updateState, updateAction, updating] = useActionState<PublisherState, FormData>(
    async (prev, formData) => {
      const result = await updatePublisher(id, prev, formData);
      if (result.ok) setEditing(false);
      return result;
    },
    {},
  );
  const [deleteState, deleteAction, deleting] = useActionState<PublisherState>(
    deletePublisher.bind(null, id),
    {},
  );

  const error = updateState.error ?? deleteState.error;

  return (
    <li className="space-y-1 py-2">
      {editing ? (
        <form action={updateAction} className="flex flex-wrap gap-2">
          <Input name="name" defaultValue={name} autoFocus required className="min-w-40 flex-1" />
          <MarginInput defaultValue={marginPercent} />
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
            {name}{" "}
            <span className="text-sm text-muted-foreground">
              ({productCount} {productCount === 1 ? "producto" : "productos"})
            </span>
          </span>
          <span className="w-16 text-right font-medium tabular-nums">{marginPercent}%</span>
          <Button size="xs" variant="ghost" onClick={() => setEditing(true)}>
            Editar
          </Button>
          <form action={deleteAction}>
            <Button
              type="submit"
              size="xs"
              variant="ghost"
              className="text-destructive"
              disabled={deleting || productCount > 0}
              title={productCount > 0 ? "Tiene productos" : undefined}
            >
              Borrar
            </Button>
          </form>
        </div>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}
    </li>
  );
}
