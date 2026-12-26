"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useState } from "react";
import { Turnstile } from "@/components/store/turnstile";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { track } from "@/lib/track";
import { submitRequest, type RequestState } from "./actions";

type Props = {
  publishers: { id: string; name: string }[];
  turnstileSiteKey: string | null;
  // Datos ya completos (desde un producto agotado o una búsqueda sin resultados).
  initial: { productId: string | null; productName: string; publisher: string };
};

const selectClass =
  "h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

function FieldError({ message }: { message?: string }) {
  return message ? <p className="text-sm text-destructive">{message}</p> : null;
}

export function RequestForm({ publishers, turnstileSiteKey, initial }: Props) {
  const [publisher, setPublisher] = useState(initial.publisher);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [state, formAction, pending] = useActionState<RequestState, FormData>(submitRequest, {});
  const waitingCaptcha = turnstileSiteKey !== null && captchaToken === null;
  const errors = state.fieldErrors ?? {};

  useEffect(() => {
    if (state.ok) track({ kind: "encargo" });
  }, [state.ok]);

  if (state.ok) {
    return (
      <div className="space-y-4 rounded-xl border p-6 text-center">
        <p className="text-lg font-semibold">¡Gracias! Recibimos tu encargo.</p>
        <p className="text-muted-foreground">
          Vamos a intentar conseguirlo. Si lo traemos, te avisamos por email o por WhatsApp.
        </p>
        <Link href="/" className={buttonVariants({ variant: "outline" })}>
          Volver a la tienda
        </Link>
      </div>
    );
  }

  // onSubmit (y no action=) para que React no vacíe el formulario si hay errores.
  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    if (captchaToken) formData.set("turnstileToken", captchaToken);
    startTransition(() => formAction(formData));
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <input type="hidden" name="productId" value={initial.productId ?? ""} />
      {/* Campo trampa para bots: oculto para las personas. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 overflow-hidden">
        <label>
          Sitio web
          <input name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      <section className="space-y-4 rounded-xl border p-4">
        <h2 className="font-semibold">¿Qué buscás?</h2>
        <div className="space-y-2">
          <Label htmlFor="productName">Producto</Label>
          <Input
            id="productName"
            name="productName"
            defaultValue={initial.productName}
            placeholder="Ej.: Wingspan, Catan: Navegantes…"
            required
          />
          <FieldError message={errors.productName} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="publisher">
            Editorial <span className="font-normal text-muted-foreground">(opcional)</span>
          </Label>
          <select
            id="publisher"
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
          <FieldError message={errors.publisher} />
        </div>
        {publisher === "otra" && (
          <div className="space-y-2">
            <Label htmlFor="otherPublisher">¿Qué editorial?</Label>
            <Input id="otherPublisher" name="otherPublisher" autoFocus required />
            <FieldError message={errors.otherPublisher} />
          </div>
        )}
        <div className="space-y-2">
          <Label htmlFor="comment">
            Comentario <span className="font-normal text-muted-foreground">(opcional)</span>
          </Label>
          <Textarea
            id="comment"
            name="comment"
            maxLength={500}
            placeholder="Ej.: la edición en español, o la expansión que te interesa."
          />
          <FieldError message={errors.comment} />
        </div>
      </section>

      <section className="space-y-4 rounded-xl border p-4">
        <h2 className="font-semibold">Tus datos</h2>
        <p className="text-sm text-muted-foreground">Para avisarte cuando lo tengamos.</p>
        <div className="space-y-2">
          <Label htmlFor="name">Nombre y apellido</Label>
          <Input id="name" name="name" autoComplete="name" required />
          <FieldError message={errors.name} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" name="email" type="email" autoComplete="email" required />
            <FieldError message={errors.email} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="phone">Teléfono (WhatsApp)</Label>
            <Input id="phone" name="phone" type="tel" autoComplete="tel" placeholder="11 1234-5678" required />
            <FieldError message={errors.phone} />
          </div>
        </div>
      </section>

      {state.error && <p className="text-sm text-destructive">{state.error}</p>}
      {/* Cada respuesta del servidor usa el token: se pide uno nuevo. */}
      {turnstileSiteKey && <Turnstile siteKey={turnstileSiteKey} onToken={setCaptchaToken} resetKey={state} />}
      <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={pending || waitingCaptcha}>
        {pending ? "Enviando…" : waitingCaptcha ? "Verificando…" : "Enviar encargo"}
      </Button>
    </form>
  );
}
