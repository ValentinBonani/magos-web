"use server";

import { inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { featuredProducts, MAX_FEATURED, products } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";

export type FeaturedState = { error?: string; ok?: boolean };

// Reemplaza la lista completa de destacados por la elegida, en ese orden.
export async function saveFeatured(productIds: string[]): Promise<FeaturedState> {
  await requireAdmin();
  const parsed = z
    .array(z.uuid())
    .max(MAX_FEATURED, `Como máximo ${MAX_FEATURED} productos.`)
    .refine((ids) => new Set(ids).size === ids.length, "Hay un producto repetido.")
    .safeParse(productIds);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const ids = parsed.data;

  if (ids.length > 0) {
    const found = await db.select({ id: products.id }).from(products).where(inArray(products.id, ids));
    if (found.length !== ids.length) return { error: "Alguno de los productos ya no existe. Recargá la página." };
  }

  await db.transaction(async (tx) => {
    await tx.delete(featuredProducts);
    if (ids.length > 0) {
      await tx.insert(featuredProducts).values(ids.map((productId, position) => ({ productId, position })));
    }
  });
  revalidatePath("/", "layout");
  return { ok: true };
}
