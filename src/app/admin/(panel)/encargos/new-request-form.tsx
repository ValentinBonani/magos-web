"use client";

import { startTransition, useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createRequest, type NewRequestState } from "./actions";

const selectClass =
  "h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

function FieldError({ message }: { message?: string }) {
  return message ? <p className="text-sm text-destructive">{message}</p> : null;
}

const optional = <span className="font-normal text-muted-foreground">(opcional)</span>;

// Cargar un encargo desde el panel (por ejemplo, alguien que lo pidió en el local). Los
// datos de contacto son opcionales.
export function NewRequestForm({ publishers }: { publishers: { id: string; name: string }[] }) {
  const [open, setOpen] = useState(false);
  const [publisher, setPublisher] = useState("");
  const [formKey, setFormKey] = useState(0);
  const [saved, setSaved] = useState(false);
  const [state, formAction, pending] = useActionState<NewRequestState, FormData>(async (prev, formData) => {
    const result = await createRequest(prev, formData);
    if (result.ok) {
      setFormKey((k) => k + 1);
      setPublisher("");
      setSaved(true);
    }
    return result;
  }, {});
  const errors = state.fieldErrors ?? {};

  if (!open) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <Button
          onClick={() => {
            setOpen(true);
            setSaved(false);
          }}
        >
          + Cargar encargo
        </Button>
        {saved && <p className="text-sm text-green-700 dark:text-green-400">Encargo cargado.</p>}
      </div>
    );
  }

  // onSubmit (y no action=) para que React no vacíe el formulario si hay errores.
  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  }

  return (
    <form key={formKey} onSubmit={handleSubmit} className="max-w-2xl space-y-4 rounded-xl border p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold">Cargar encargo</h2>
        {saved && <p className="text-sm text-green-700 dark:text-green-400">Listo, quedó en Pendientes. Podés cargar otro.</p>}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="nr-productName">Producto</Label>
          <Input id="nr-productName" name="productName" placeholder="Ej.: Wingspan" required autoFocus />
          <FieldError message={errors.productName} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="nr-publisher">Editorial {optional}</Label>
          <select
            id="nr-publisher"
            name="publisher"
            value={publisher}
            onChange={(e) => setPublisher(e.target.value)}
            className={selectClass}
          >
            <option value="">No sé</option>
            {publishers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
            <option value="otra">Otra</option>
          </select>
        </div>
        {publisher === "otra" && (
          <div className="space-y-2 sm:col-start-2">
            <Label htmlFor="nr-otherPublisher">¿Qué editorial?</Label>
            <Input id="nr-otherPublisher" name="otherPublisher" required />
            <FieldError message={errors.otherPublisher} />
          </div>
        )}
      </div>
      <div className="space-y-2">
        <Label htmlFor="nr-comment">Comentario {optional}</Label>
        <Textarea id="nr-comment" name="comment" maxLength={500} rows={2} />
        <FieldError message={errors.comment} />
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium">
          Contacto {optional}
        </p>
        <p className="text-xs text-muted-foreground">
          Para avisarle cuando llegue. Si ponés el email, le llega la confirmación del encargo.
        </p>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <Input name="name" placeholder="Nombre" aria-label="Nombre" maxLength={100} />
            <FieldError message={errors.name} />
          </div>
          <div className="space-y-1">
            <Input name="phone" type="tel" placeholder="Teléfono (WhatsApp)" aria-label="Teléfono" maxLength={30} />
            <FieldError message={errors.phone} />
          </div>
          <div className="space-y-1">
            <Input name="email" type="email" placeholder="Email" aria-label="Email" maxLength={200} />
            <FieldError message={errors.email} />
          </div>
        </div>
      </div>

      {state.error && <p className="text-sm text-destructive">{state.error}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Guardando…" : "Guardar encargo"}
        </Button>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={pending}>
          Cerrar
        </Button>
      </div>
    </form>
  );
}
