"use client";

import Link from "next/link";
import { startTransition, useActionState, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ImageUploader } from "../productos/image-uploader";
import type { EventFormState } from "./actions";
import { MAX_WEEKS } from "./constants";

const selectClass =
  "h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

type Props = {
  action: (state: EventFormState, formData: FormData) => Promise<EventFormState>;
  types: { id: string; name: string }[];
  event?: {
    title: string;
    description: string;
    startsAt: string;
    imagePath: string | null;
    typeId: string | null;
    gameSystem: string | null;
    host: string | null;
    seats: number | null;
    price: number | null;
  };
};

function FieldError({ message }: { message?: string }) {
  return message ? <p className="text-sm text-destructive">{message}</p> : null;
}

// Solo al crear: genera un evento por semana, que después se editan por separado.
function RepeatFields({ error }: { error?: string }) {
  const [repeat, setRepeat] = useState(false);
  return (
    <div className="space-y-2">
      <label className="flex w-fit items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={repeat}
          onChange={(e) => setRepeat(e.target.checked)}
          className="size-4 accent-primary"
        />
        Repetir cada semana
      </label>
      {repeat && (
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm">
            <Label htmlFor="weeks">Cantidad de fechas</Label>
            <Input id="weeks" name="weeks" type="number" min={2} max={MAX_WEEKS} defaultValue={4} required className="w-20" />
          </div>
          <p className="text-sm text-muted-foreground">
            Se crea un evento por semana, el mismo día y a la misma hora, contando esta fecha. Después cada uno se
            edita o se borra por separado.
          </p>
        </div>
      )}
      <FieldError message={error} />
    </div>
  );
}

export function EventForm({ action, types, event }: Props) {
  const [state, formAction, pending] = useActionState(action, {});
  const errors = state.fieldErrors ?? {};

  // onSubmit para que React no vacíe el formulario si hay errores.
  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    startTransition(() => formAction(formData));
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <Card>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="title">Título *</Label>
            <Input id="title" name="title" defaultValue={event?.title} placeholder="Torneo de Catan" required />
            <FieldError message={errors.title} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="typeId">Tipo *</Label>
            <select
              id="typeId"
              name="typeId"
              defaultValue={(event ? event.typeId : types[0]?.id) ?? ""}
              required
              className={selectClass}
            >
              <option value="" disabled>
                Elegí un tipo
              </option>
              {types.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <p className="text-sm text-muted-foreground">
              Se agregan y editan en{" "}
              <Link href="/admin/eventos/tipos" className="text-primary hover:underline">
                Tipos de evento
              </Link>
              .
            </p>
            <FieldError message={errors.typeId} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="startsAt">Fecha y hora *</Label>
            <Input id="startsAt" name="startsAt" type="datetime-local" defaultValue={event?.startsAt} required className="w-fit" />
            <FieldError message={errors.startsAt} />
          </div>
          {!event && <RepeatFields error={errors.weeks} />}
          <div className="space-y-2">
            <Label htmlFor="description">Descripción *</Label>
            <Textarea
              id="description"
              name="description"
              rows={6}
              defaultValue={event?.description}
              placeholder="Qué es, cuánto sale, cómo anotarse (por WhatsApp)…"
              required
            />
            <FieldError message={errors.description} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Datos opcionales, pensados para las mesas de rol. En la web solo se muestran los que completes.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="gameSystem">Sistema de juego</Label>
              <Input id="gameSystem" name="gameSystem" defaultValue={event?.gameSystem ?? ""} placeholder="D&D 5e" maxLength={80} />
              <FieldError message={errors.gameSystem} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="host">Quién dirige</Label>
              <Input id="host" name="host" defaultValue={event?.host ?? ""} maxLength={80} />
              <FieldError message={errors.host} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="seats">Cupos</Label>
              <Input id="seats" name="seats" type="number" min={1} max={1000} defaultValue={event?.seats ?? ""} />
              <FieldError message={errors.seats} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="price">Precio por persona ($)</Label>
              <Input id="price" name="price" type="number" min={0} defaultValue={event?.price ?? ""} placeholder="0 = gratis" />
              <FieldError message={errors.price} />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-2">
          <Label>Imagen</Label>
          <ImageUploader initialPaths={event?.imagePath ? [event.imagePath] : []} error={errors.images} max={1} />
        </CardContent>
      </Card>

      {state.error && <p className="text-sm text-destructive">{state.error}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Guardando…" : "Guardar"}
        </Button>
        <Link href="/admin/eventos" className={buttonVariants({ variant: "ghost" })}>
          Cancelar
        </Link>
      </div>
    </form>
  );
}
