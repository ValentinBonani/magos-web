"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { COUNTER_PAYMENT_METHODS } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { createCounterSale, OrderError } from "@/lib/orders";

export type SaleResult = { error?: string; sale?: { id: string; number: number; total: number } };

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
  })
  .refine((d) => d.lines.length + d.consumableLines.length > 0, "Agregá al menos un producto.");

export async function registerSale(input: z.input<typeof schema>): Promise<SaleResult> {
  await requireAdmin();
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  try {
    const order = await createCounterSale({ ...parsed.data, customerName: parsed.data.customerName || null });
    // Cambió el stock (tienda y panel).
    revalidatePath("/", "layout");
    return { sale: { id: order.id, number: order.number, total: order.total } };
  } catch (error) {
    if (error instanceof OrderError) return { error: `${error.message} Si el stock del sistema está mal, corregilo en Productos.` };
    throw error;
  }
}
