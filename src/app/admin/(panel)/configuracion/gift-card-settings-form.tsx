"use client";

import { startTransition, useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { saveGiftCardSettings, type SettingsState } from "./actions";

export function GiftCardSettingsForm(props: { amounts: number[]; min: number; max: number }) {
  const [state, formAction, pending] = useActionState<SettingsState, FormData>(saveGiftCardSettings, {});

  // onSubmit para que React no vacíe los campos al guardar.
  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  }

  return (
    <Card>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="giftCardAmounts">Montos sugeridos ($, separados por coma)</Label>
            <Input
              id="giftCardAmounts"
              name="giftCardAmounts"
              defaultValue={props.amounts.map((a) => a.toLocaleString("es-AR")).join(", ")}
              required
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="giftCardMin">Mínimo ($)</Label>
              <Input id="giftCardMin" name="giftCardMin" type="number" min={1000} defaultValue={props.min} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="giftCardMax">Máximo ($)</Label>
              <Input id="giftCardMax" name="giftCardMax" type="number" min={1000} defaultValue={props.max} required />
            </div>
          </div>
          {state.error && <p className="text-sm text-destructive">{state.error}</p>}
          {state.ok && <p className="text-sm text-green-700 dark:text-green-400">Guardado.</p>}
          <Button type="submit" disabled={pending}>
            {pending ? "Guardando…" : "Guardar"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
