"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createEventType, deleteEventType, updateEventType, type EventTypeState } from "./actions";

function ColorInput({ defaultValue }: { defaultValue: string }) {
  return (
    <input
      type="color"
      name="color"
      defaultValue={defaultValue}
      aria-label="Color"
      title="Color en el calendario"
      className="h-8 w-10 shrink-0 cursor-pointer rounded-lg border border-input bg-transparent p-1"
    />
  );
}

export function NewEventTypeForm() {
  const [state, formAction, pending] = useActionState<EventTypeState, FormData>(createEventType, {});
  return (
    <form action={formAction} className="space-y-1 border-t pt-3">
      <div className="flex gap-2">
        <ColorInput defaultValue="#e8604c" />
        <Input name="name" placeholder="Nuevo tipo" aria-label="Nombre del tipo nuevo" maxLength={40} required />
        <Button type="submit" disabled={pending}>
          Agregar
        </Button>
      </div>
      {state.error && <p className="text-sm text-destructive">{state.error}</p>}
    </form>
  );
}

type RowProps = { id: string; name: string; color: string; eventCount: number };

export function EventTypeRow({ id, name, color, eventCount }: RowProps) {
  const [editing, setEditing] = useState(false);
  const [updateState, updateAction, updating] = useActionState<EventTypeState, FormData>(async (prev, formData) => {
    const result = await updateEventType(id, prev, formData);
    if (result.ok) setEditing(false);
    return result;
  }, {});
  const [deleteState, deleteAction, deleting] = useActionState<EventTypeState>(deleteEventType.bind(null, id), {});
  const error = updateState.error ?? deleteState.error;

  return (
    <li className="space-y-1">
      {editing ? (
        <form action={updateAction} className="flex gap-2">
          <ColorInput defaultValue={color} />
          <Input name="name" defaultValue={name} aria-label="Nombre" maxLength={40} autoFocus required />
          <Button type="submit" size="sm" disabled={updating}>
            Guardar
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>
            Cancelar
          </Button>
        </form>
      ) : (
        <div className="flex items-center gap-2">
          <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />
          <span className="flex-1">
            {name} <span className="text-sm text-muted-foreground">({eventCount})</span>
          </span>
          <Button size="xs" variant="ghost" onClick={() => setEditing(true)}>
            Editar
          </Button>
          <form action={deleteAction}>
            <Button
              type="submit"
              size="xs"
              variant="ghost"
              className="text-destructive"
              disabled={deleting || eventCount > 0}
              title={eventCount > 0 ? "Tiene eventos" : undefined}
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
