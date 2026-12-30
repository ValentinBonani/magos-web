"use client";

import { useRouter } from "next/navigation";
import { startTransition, useActionState, useEffect, useState } from "react";
import { Turnstile } from "@/components/store/turnstile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatPrice } from "@/lib/format";
import { track } from "@/lib/track";
import { cn } from "@/lib/utils";
import { buyGiftCard, type GiftCardState } from "./actions";

type Method = "mercadopago" | "transferencia";

const METHODS: { value: Method; title: string; description: string }[] = [
  {
    value: "mercadopago",
    title: "Mercado Pago",
    description: "Tarjeta de crédito, débito o dinero en cuenta. La gift card llega al instante.",
  },
  {
    value: "transferencia",
    title: "Transferencia bancaria",
    description: "Transferís y subís el comprobante. La gift card llega cuando confirmamos el pago.",
  },
];

function FieldError({ message }: { message?: string }) {
  return message ? <p className="text-sm text-destructive">{message}</p> : null;
}

export function GiftCardForm(props: {
  amounts: number[];
  min: number;
  max: number;
  minDate: string;
  maxDate: string;
  mercadoPagoEnabled: boolean;
  turnstileSiteKey: string | null;
}) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState<GiftCardState, FormData>(buyGiftCard, {});
  const [amount, setAmount] = useState("");
  const methods = METHODS.filter((m) => m.value !== "mercadopago" || props.mercadoPagoEnabled);
  const [method, setMethod] = useState<Method>(methods[0].value);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const waitingCaptcha = props.turnstileSiteKey !== null && captchaToken === null;
  const errors = state.fieldErrors ?? {};
  const value = Number(amount.replace(/\D/g, "") || 0);
  const valid = value >= props.min && value <= props.max;

  useEffect(() => {
    if (!state.token) return;
    track({ kind: "pedido", token: state.token });
    if (state.paymentUrl) window.location.assign(state.paymentUrl);
    else router.replace(`/pedido/${state.token}`);
  }, [state.token, state.paymentUrl, router]);

  if (state.token) {
    return (
      <p className="text-muted-foreground">
        {state.paymentUrl ? "Te llevamos a Mercado Pago para pagar…" : "Listo, te llevamos a tu pedido…"}
      </p>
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
    <form onSubmit={handleSubmit} className="grid gap-6 md:grid-cols-[1fr_18rem]">
      <div className="space-y-6">
        <section className="space-y-3 rounded-xl border p-4">
          <h2 className="font-semibold">¿De cuánto?</h2>
          <div className="flex flex-wrap gap-2">
            {props.amounts.map((a) => (
              <button
                key={a}
                type="button"
                aria-pressed={value === a}
                onClick={() => setAmount(String(a))}
                className={cn(
                  "rounded-lg border px-4 py-2 font-medium transition-colors",
                  value === a ? "border-primary bg-primary/10 text-primary" : "hover:bg-muted/50",
                )}
              >
                {formatPrice(a)}
              </button>
            ))}
          </div>
          <div className="space-y-2">
            <Label htmlFor="amount">Monto ($)</Label>
            <Input
              id="amount"
              name="amount"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              inputMode="numeric"
              autoComplete="off"
              placeholder="O escribí otro monto"
              className="max-w-56"
              required
            />
            <p className={cn("text-sm", amount !== "" && !valid ? "text-destructive" : "text-muted-foreground")}>
              Entre {formatPrice(props.min)} y {formatPrice(props.max)}.
            </p>
            <FieldError message={errors.amount} />
          </div>
        </section>

        <section className="space-y-4 rounded-xl border p-4">
          <div>
            <h2 className="font-semibold">¿Para quién es?</h2>
            <p className="text-sm text-muted-foreground">
              Todo opcional. A vos te llega siempre por email, con un link para reenviarla.
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="recipientName">Nombre</Label>
            <Input id="recipientName" name="recipientName" maxLength={100} autoComplete="off" />
            <FieldError message={errors.recipientName} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="recipientEmail">Email, si querés que se la mandemos</Label>
              <Input id="recipientEmail" name="recipientEmail" type="email" maxLength={200} autoComplete="off" />
              <FieldError message={errors.recipientEmail} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="sendDate">Qué día (vacío = apenas pagues)</Label>
              <Input id="sendDate" name="sendDate" type="date" min={props.minDate} max={props.maxDate} />
              <FieldError message={errors.sendDate} />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="message">Dedicatoria</Label>
            <Textarea id="message" name="message" maxLength={500} rows={3} placeholder="¡Feliz cumple! Elegí el que más te guste." />
            <FieldError message={errors.message} />
          </div>
        </section>

        <section className="space-y-4 rounded-xl border p-4">
          <h2 className="font-semibold">Tus datos</h2>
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
              <Label htmlFor="phone">Teléfono</Label>
              <Input id="phone" name="phone" type="tel" autoComplete="tel" placeholder="11 1234-5678" required />
              <FieldError message={errors.phone} />
            </div>
          </div>
        </section>

        <fieldset className="space-y-3 rounded-xl border p-4">
          <legend className="px-1 font-semibold">¿Cómo vas a pagar?</legend>
          {methods.map((m) => (
            <label
              key={m.value}
              className={cn(
                "flex cursor-pointer gap-3 rounded-lg border p-3 transition-colors",
                method === m.value ? "border-primary bg-primary/5" : "hover:bg-muted/50",
              )}
            >
              <input
                type="radio"
                name="paymentMethod"
                value={m.value}
                checked={method === m.value}
                onChange={() => setMethod(m.value)}
                className="mt-1 accent-primary"
                required
              />
              <span className="space-y-1">
                <span className="block font-medium">{m.title}</span>
                <span className="block text-sm text-muted-foreground">{m.description}</span>
              </span>
            </label>
          ))}
          <FieldError message={errors.paymentMethod} />
        </fieldset>
      </div>

      <aside className="h-fit space-y-3 rounded-xl border p-4 md:sticky md:top-28">
        <h2 className="font-semibold">Resumen</h2>
        <div className="flex justify-between text-lg font-semibold">
          <span>Gift card</span>
          <span>{valid ? formatPrice(value) : "—"}</span>
        </div>
        <p className="text-sm text-muted-foreground">Pagás lo mismo que vale. Se usa en la web o en el local.</p>
        {state.error && <p className="text-sm text-destructive">{state.error}</p>}
        {/* Cada respuesta del servidor usa el token: se pide uno nuevo. */}
        {props.turnstileSiteKey && (
          <Turnstile siteKey={props.turnstileSiteKey} onToken={setCaptchaToken} resetKey={state} />
        )}
        <Button type="submit" size="lg" className="w-full" disabled={pending || waitingCaptcha || !valid}>
          {pending
            ? "Enviando…"
            : !valid
              ? "Elegí el monto"
              : waitingCaptcha
                ? "Verificando…"
                : method === "mercadopago"
                  ? "Ir a pagar"
                  : "Comprar"}
        </Button>
      </aside>
    </form>
  );
}
