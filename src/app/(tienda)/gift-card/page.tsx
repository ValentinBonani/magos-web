import type { Metadata } from "next";
import { mercadoPagoEnabled } from "@/lib/mercadopago";
import { getSettings } from "@/lib/settings";
import { addDays, argentinaToday } from "@/lib/stats";
import { turnstileSiteKey } from "@/lib/turnstile";
import { MAX_SEND_DAYS } from "./constants";
import { GiftCardForm } from "./gift-card-form";

export const metadata: Metadata = {
  title: "Gift cards — Magos del Sur",
  description: "Regalá juegos, mesas o lo que quieran elegir: una gift card de Magos del Sur que no vence.",
};

// La fecha mínima de envío depende del día.
export const dynamic = "force-dynamic";

export default async function GiftCardPage() {
  const settings = await getSettings();
  const today = argentinaToday();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-2">
        <h1 className="text-3xl font-semibold">Regalá una gift card</h1>
        <p className="text-muted-foreground">
          Sirve para juegos, mesas y todo lo que hay en Magos del Sur. No vence, y si no se gasta entera queda el saldo.
        </p>
      </div>
      <GiftCardForm
        amounts={settings.giftCardAmounts}
        min={settings.giftCardMin}
        max={settings.giftCardMax}
        minDate={today}
        maxDate={addDays(today, MAX_SEND_DAYS)}
        mercadoPagoEnabled={mercadoPagoEnabled()}
        turnstileSiteKey={turnstileSiteKey()}
      />
    </div>
  );
}
