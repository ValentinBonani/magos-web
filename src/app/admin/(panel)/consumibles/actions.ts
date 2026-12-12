"use server";

import { and, eq, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { consumables } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";

export type ConsumableState = { error?: string; ok?: boolean };

// "1.500" o "$ 1500" -> 1500. Vacío -> undefined.
const toInt = (v: unknown) => {
  const s = String(v ?? "").replace(/[^\d]/g, "");
  return s === "" ? undefined : Number(s);
};

const consumableSchema = z.object({
  name: z.string().trim().min(1, "Falta el nombre.").max(80, "El nombre es muy largo."),
  price: z.preprocess(
    toInt,
    z
      .number({ error: "Falta el precio." })
      .int()
      .min(1, "El precio tiene que ser mayor a 0.")
      .max(10_000_000, "Precio demasiado alto."),
  ),
  cost: z.preprocess(
    (v) => toInt(v) ?? null,
    z
      .number()
      .int()
      .min(1, "El costo tiene que ser mayor a 0 (o dejalo vacío).")
      .max(10_000_000, "Costo demasiado alto.")
      .nullable(),
  ),
});

function parse(formData: FormData) {
  return consumableSchema.safeParse({
    name: formData.get("name"),
    price: formData.get("price"),
    cost: formData.get("cost"),
  });
}

async function nameTaken(name: string, exceptId?: string) {
  const [row] = await db
    .select({ id: consumables.id })
    .from(consumables)
    .where(
      and(
        eq(sql`lower(${consumables.name})`, name.toLowerCase()),
        exceptId ? ne(consumables.id, exceptId) : undefined,
      ),
    )
    .limit(1);
  return Boolean(row);
}

function revalidate() {
  revalidatePath("/admin", "layout");
}

export async function createConsumable(_prev: ConsumableState, formData: FormData): Promise<ConsumableState> {
  await requireAdmin();
  const parsed = parse(formData);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (await nameTaken(parsed.data.name)) return { error: "Ya hay un consumible con ese nombre." };

  await db.insert(consumables).values(parsed.data);
  revalidate();
  return { ok: true };
}

// Cambiar precio o costo vale para lo que se cargue de acá en adelante.
export async function updateConsumable(
  id: string,
  _prev: ConsumableState,
  formData: FormData,
): Promise<ConsumableState> {
  await requireAdmin();
  const parsed = parse(formData);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (await nameTaken(parsed.data.name, id)) return { error: "Ya hay un consumible con ese nombre." };

  await db.update(consumables).set(parsed.data).where(eq(consumables.id, id));
  revalidate();
  return { ok: true };
}

export async function deleteConsumable(id: string): Promise<ConsumableState> {
  await requireAdmin();
  await db.delete(consumables).where(eq(consumables.id, id));
  revalidate();
  return { ok: true };
}
