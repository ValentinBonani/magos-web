"use server";

import { and, count, eq, isNotNull, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { products, publishers } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { MAX_MARGIN_PERCENT } from "@/lib/pricing";

// repriced: a cuántos productos se les aplicó el % nuevo.
export type PublisherState = { error?: string; ok?: boolean; repriced?: number };

const publisherSchema = z.object({
  name: z.string().trim().min(1, "Falta el nombre.").max(80, "El nombre es muy largo."),
  marginPercent: z.preprocess(
    (v) => {
      const s = String(v ?? "").replace(/[%\s]/g, "");
      return s === "" ? undefined : Number(s);
    },
    z
      .number({ error: "El % de ganancia tiene que ser un número." })
      .int("El % de ganancia tiene que ser un número entero.")
      .min(0, "El % no puede ser negativo.")
      .max(MAX_MARGIN_PERCENT, `Máximo ${MAX_MARGIN_PERCENT}%.`),
  ),
});

function parse(formData: FormData) {
  return publisherSchema.safeParse({
    name: formData.get("name"),
    marginPercent: formData.get("marginPercent"),
  });
}

async function nameTaken(name: string, exceptId?: string) {
  const [row] = await db
    .select({ id: publishers.id })
    .from(publishers)
    .where(
      and(
        eq(sql`lower(${publishers.name})`, name.toLowerCase()),
        exceptId ? ne(publishers.id, exceptId) : undefined,
      ),
    )
    .limit(1);
  return Boolean(row);
}

function revalidate() {
  revalidatePath("/", "layout");
}

export async function createPublisher(
  _prev: PublisherState,
  formData: FormData,
): Promise<PublisherState> {
  await requireAdmin();

  const parsed = parse(formData);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (await nameTaken(parsed.data.name)) return { error: "Ya existe una editorial con ese nombre." };

  await db.insert(publishers).values(parsed.data);
  revalidate();
  return { ok: true };
}

// Cambiar el % solo afecta a los productos que se carguen de acá en adelante, salvo que
// se pida aplicarlo (applyToProducts): ahí se recalcula el precio de todos los productos
// de la editorial que tengan costo. Si cambia el nombre, se actualiza en todos sus productos.
export async function updatePublisher(
  id: string,
  _prev: PublisherState,
  formData: FormData,
): Promise<PublisherState> {
  await requireAdmin();

  const parsed = parse(formData);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (await nameTaken(parsed.data.name, id)) return { error: "Ya existe una editorial con ese nombre." };

  const applyToProducts = formData.get("applyToProducts") === "1";
  const repriced = await db.transaction(async (tx) => {
    const [current] = await tx.select().from(publishers).where(eq(publishers.id, id)).limit(1);
    if (!current) return null;
    await tx.update(publishers).set(parsed.data).where(eq(publishers.id, id));
    if (current.name !== parsed.data.name) {
      await tx
        .update(products)
        .set({ publisher: parsed.data.name })
        .where(eq(products.publisher, current.name));
    }
    if (!applyToProducts) return 0;
    const { marginPercent } = parsed.data;
    const updated = await tx
      .update(products)
      .set({
        marginPercent,
        // Misma cuenta que salePrice (src/lib/pricing.ts).
        price: sql`round(${products.cost}::numeric * ${100 + marginPercent}::int / 100)::int`,
      })
      .where(and(eq(products.publisher, parsed.data.name), isNotNull(products.cost)))
      .returning({ id: products.id });
    return updated.length;
  });
  if (repriced === null) return { error: "La editorial ya no existe." };

  revalidate();
  return { ok: true, repriced };
}

export async function deletePublisher(id: string): Promise<PublisherState> {
  await requireAdmin();

  const [publisher] = await db.select().from(publishers).where(eq(publishers.id, id)).limit(1);
  if (!publisher) return { ok: true };
  const [{ total }] = await db
    .select({ total: count() })
    .from(products)
    .where(eq(products.publisher, publisher.name));
  if (total > 0) {
    return { error: "No se puede borrar: tiene productos. Cambiales la editorial primero." };
  }

  await db.delete(publishers).where(eq(publishers.id, id));
  revalidate();
  return { ok: true };
}
