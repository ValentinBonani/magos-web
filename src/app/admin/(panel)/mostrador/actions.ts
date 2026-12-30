"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { COUNTER_PAYMENT_METHODS } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { deliverGiftCard } from "@/lib/gift-card-emails";
import { GiftCardError } from "@/lib/gift-cards";
import { createCounterSale, OrderError } from "@/lib/orders";

export type SaleResult = {
  error?: string;
  sale?: {
    id: string;
    number: number;
    total: number;
    // emailed: null = no se cargó un email.
    giftCards: { id: string; code: string; amount: number; email: string; emailed: boolean | null }[];
  };
};

const schema = z
  .object({
    lines: z.array(z.object({ productId: z.uuid(), quantity: z.number().int().min(1).max(999) })).max(100),
    consumableLines: z
      .array(z.object({ consumableId: z.uuid(), quantity: z.number().int().min(1).max(999) }))
      .max(100)
      .default([]),
    // Medios de pago en orden: todos traen el monto menos el último ("el resto").
    payments: z
      .array(
        z.object({
          method: z.enum(COUNTER_PAYMENT_METHODS, { error: "Elegí el medio de pago." }),
          amount: z.number().int().min(1, "Los montos tienen que ser mayores a 0.").max(100_000_000).nullable(),
        }),
      )
      .min(1, "Elegí el medio de pago.")
      .max(COUNTER_PAYMENT_METHODS.length),
    customerName: z.string().trim().max(100),
    // Precio final editado a mano; null = el calculado.
    finalTotal: z.number().int().min(0, "El precio final no puede ser negativo.").nullable().default(null),
    // Productos al precio de adquisición (se los lleva un socio).
    atCost: z.boolean().default(false),
    // Gift cards que se venden.
    giftCards: z
      .array(
        z.object({
          amount: z.number().int().min(1),
          buyerName: z.string().trim().max(100),
          recipientName: z.string().trim().max(100),
          recipientEmail: z.string().trim().pipe(z.union([z.literal(""), z.email()], { error: "El email de la gift card no es válido." })),
          message: z.string().trim().max(500),
        }),
      )
      .max(20)
      .default([]),
    // La gift card con que se paga (si es uno de los medios).
    giftCardCode: z.string().trim().max(100).default(""),
  })
  .refine((d) => d.lines.length + d.consumableLines.length + d.giftCards.length > 0, "Agregá al menos un producto.");

export async function registerSale(input: z.input<typeof schema>): Promise<SaleResult> {
  await requireAdmin();
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  try {
    const { order, giftCards } = await createCounterSale({ ...parsed.data, customerName: parsed.data.customerName || null });
    // La venta ya está hecha: si un email falla, se avisa y se puede reenviar.
    const cards = await Promise.all(
      giftCards.map(async (card) => ({
        id: card.id,
        code: card.code!,
        amount: card.amount,
        email: card.recipientEmail,
        emailed: card.recipientEmail ? await deliverGiftCard(card, card.amount) : null,
      })),
    );
    // Cambió el stock (tienda y panel).
    revalidatePath("/", "layout");
    return { sale: { id: order.id, number: order.number, total: order.total, giftCards: cards } };
  } catch (error) {
    if (error instanceof GiftCardError) return { error: error.message };
    if (error instanceof OrderError) return { error: `${error.message} Si el stock del sistema está mal, corregilo en Productos.` };
    throw error;
  }
}
