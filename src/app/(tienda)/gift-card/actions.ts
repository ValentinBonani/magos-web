"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { fromArgentinaInputValue } from "@/lib/format";
import { mercadoPagoEnabled } from "@/lib/mercadopago";
import { createGiftCardOrder, OrderError } from "@/lib/orders";
import { addDays, argentinaToday, isDay } from "@/lib/stats";
import { verifyTurnstile } from "@/lib/turnstile";
import { MAX_SEND_DAYS, SEND_HOUR } from "./constants";

type Field = "amount" | "recipientName" | "recipientEmail" | "sendDate" | "message" | "name" | "email" | "phone" | "paymentMethod";

export type GiftCardState = {
  error?: string;
  fieldErrors?: Partial<Record<Field, string>>;
  token?: string;
  // Mercado Pago: link de pago al que hay que mandar al cliente.
  paymentUrl?: string;
};

const schema = z
  .object({
    amount: z.coerce.number({ error: "Elegí el monto." }).int("Sin centavos.").min(1, "Elegí el monto."),
    recipientName: z.string().trim().max(100, "Máximo 100 caracteres."),
    recipientEmail: z
      .string()
      .trim()
      .toLowerCase()
      .max(200)
      .pipe(z.union([z.literal(""), z.email()], { error: "Ingresá un email válido." })),
    // Vacío = apenas se acredite el pago.
    sendDate: z.string(),
    message: z.string().trim().max(500, "Máximo 500 caracteres."),
    name: z.string().trim().min(2, "Ingresá tu nombre.").max(100),
    email: z.email("Ingresá un email válido.").trim().toLowerCase().max(200),
    phone: z
      .string()
      .trim()
      .max(30)
      .refine((v) => v.replace(/\D/g, "").length >= 8, "Ingresá un teléfono válido."),
    paymentMethod: z.enum(["transferencia", "mercadopago"], { error: "Elegí cómo vas a pagar." }),
  })
  .superRefine((d, ctx) => {
    if (!d.sendDate) return;
    const today = argentinaToday();
    if (!isDay(d.sendDate) || d.sendDate < today || d.sendDate > addDays(today, MAX_SEND_DAYS)) {
      ctx.addIssue({ code: "custom", path: ["sendDate"], message: "Elegí una fecha desde hoy y hasta dentro de un año." });
    } else if (!d.recipientEmail) {
      ctx.addIssue({ code: "custom", path: ["recipientEmail"], message: "Para programar el envío, poné el email de quien la recibe." });
    }
  });

export async function buyGiftCard(_prev: GiftCardState, formData: FormData): Promise<GiftCardState> {
  const text = (key: string) => String(formData.get(key) ?? "");
  const parsed = schema.safeParse({
    amount: text("amount").replace(/\D/g, ""),
    recipientName: text("recipientName"),
    recipientEmail: text("recipientEmail"),
    sendDate: text("sendDate"),
    message: text("message"),
    name: text("name"),
    email: text("email"),
    phone: text("phone"),
    paymentMethod: formData.get("paymentMethod"),
  });
  if (!parsed.success) {
    const fieldErrors: GiftCardState["fieldErrors"] = {};
    for (const issue of parsed.error.issues) fieldErrors[issue.path[0] as Field] ??= issue.message;
    return { error: "Revisá los datos marcados.", fieldErrors };
  }
  const { sendDate, name, email, phone, ...d } = parsed.data;
  if (d.paymentMethod === "mercadopago" && !mercadoPagoEnabled()) {
    return { fieldErrors: { paymentMethod: "Mercado Pago todavía no está disponible." } };
  }

  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  if (!(await verifyTurnstile(text("turnstileToken") || null, ip))) {
    return { error: "No pudimos verificar que no seas un robot. Probá de nuevo." };
  }

  try {
    const order = await createGiftCardOrder({
      ...d,
      // Para hoy no se programa: sale apenas se acredita el pago.
      sendAt: sendDate && sendDate > argentinaToday() ? fromArgentinaInputValue(`${sendDate}T${SEND_HOUR}`) : null,
      customerName: name,
      customerEmail: email,
      customerPhone: phone,
      customerIp: ip,
    });
    return { token: order.token, paymentUrl: order.mpInitPoint ?? undefined };
  } catch (error) {
    if (error instanceof OrderError) return { error: error.message };
    console.error("[gift cards] Error creando la compra:", error);
    return { error: "No pudimos registrar la compra. Probá de nuevo en un momento." };
  }
}
