"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { saveInvoiceNumber, type InvoiceState } from "../actions";

// Número de factura editable en el lugar: si no hay, se muestra el campo directo.
export function InvoiceNumber({ id, value }: { id: string; value: string | null }) {
  const [editing, setEditing] = useState(false);
  const [state, formAction, pending] = useActionState<InvoiceState, FormData>(async (prev, formData) => {
    const result = await saveInvoiceNumber(id, prev, formData);
    if (result.ok) setEditing(false);
    return result;
  }, {});

  if (value && !editing) {
    return (
      <div className="flex items-center gap-2">
        <span className="font-medium">{value}</span>
        <Button size="xs" variant="ghost" onClick={() => setEditing(true)}>
          Editar
        </Button>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-1">
      <div className="flex gap-2">
        <Input
          name="invoiceNumber"
          defaultValue={value ?? ""}
          placeholder="Ej.: 0001-00001234"
          maxLength={40}
          autoFocus={editing}
          aria-label="Número de factura"
          className="h-8"
        />
        <Button type="submit" size="sm" disabled={pending}>
          Guardar
        </Button>
        {editing && (
          <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(false)}>
            Cancelar
          </Button>
        )}
      </div>
      {state.error && <p className="text-xs text-destructive">{state.error}</p>}
    </form>
  );
}
