"use server";

import { and, eq, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { playTables, turnTypes } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { getOpenSessionId } from "@/lib/table-sessions";

export type FormState = { error?: string; ok?: boolean };

// "6.000" o "$ 6000" -> 6000. Vacío -> undefined.
const toInt = (v: unknown) => {
  const s = String(v ?? "").replace(/[^\d]/g, "");
  return s === "" ? undefined : Number(s);
};

const name = z.string().trim().min(1, "Falta el nombre.").max(60, "El nombre es muy largo.");

function revalidate() {
  revalidatePath("/admin/mesas", "layout");
}

// ---------- Mesas ----------

async function tableNameTaken(value: string, exceptId?: string) {
  const [row] = await db
    .select({ id: playTables.id })
    .from(playTables)
    .where(
      and(
        eq(sql`lower(${playTables.name})`, value.toLowerCase()),
        exceptId ? ne(playTables.id, exceptId) : undefined,
      ),
    )
    .limit(1);
  return Boolean(row);
}

export async function createTable(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = name.safeParse(formData.get("name"));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (await tableNameTaken(parsed.data)) return { error: "Ya hay una mesa con ese nombre." };

  await db.insert(playTables).values({ name: parsed.data });
  revalidate();
  return { ok: true };
}

export async function updateTable(id: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = name.safeParse(formData.get("name"));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (await tableNameTaken(parsed.data, id)) return { error: "Ya hay una mesa con ese nombre." };

  await db.update(playTables).set({ name: parsed.data }).where(eq(playTables.id, id));
  revalidate();
  return { ok: true };
}

// Las mesas ya usadas conservan su nombre en el historial.
export async function deleteTable(id: string): Promise<FormState> {
  await requireAdmin();
  if (await getOpenSessionId(id)) return { error: "La mesa está ocupada: liberala antes de borrarla." };
  await db.delete(playTables).where(eq(playTables.id, id));
  revalidate();
  return { ok: true };
}

// ---------- Tipos de turno ----------

const turnTypeSchema = z.object({
  name,
  minutes: z.preprocess(
    toInt,
    z
      .number({ error: "Falta la duración (en minutos)." })
      .int()
      .min(1, "La duración tiene que ser mayor a 0.")
      .max(1440, "Máximo 1440 minutos (24 horas)."),
  ),
  price: z.preprocess(
    toInt,
    z.number({ error: "Falta el precio." }).int().max(10_000_000, "Precio demasiado alto."),
  ),
});

function parseTurnType(formData: FormData) {
  return turnTypeSchema.safeParse({
    name: formData.get("name"),
    minutes: formData.get("minutes"),
    price: formData.get("price"),
  });
}

async function turnNameTaken(value: string, exceptId?: string) {
  const [row] = await db
    .select({ id: turnTypes.id })
    .from(turnTypes)
    .where(
      and(
        eq(sql`lower(${turnTypes.name})`, value.toLowerCase()),
        exceptId ? ne(turnTypes.id, exceptId) : undefined,
      ),
    )
    .limit(1);
  return Boolean(row);
}

export async function createTurnType(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseTurnType(formData);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (await turnNameTaken(parsed.data.name)) return { error: "Ya hay un turno con ese nombre." };

  await db.insert(turnTypes).values(parsed.data);
  revalidate();
  return { ok: true };
}

// Cambiar el precio vale para los turnos que se carguen de acá en adelante.
export async function updateTurnType(id: string, _prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseTurnType(formData);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (await turnNameTaken(parsed.data.name, id)) return { error: "Ya hay un turno con ese nombre." };

  await db.update(turnTypes).set(parsed.data).where(eq(turnTypes.id, id));
  revalidate();
  return { ok: true };
}

export async function deleteTurnType(id: string): Promise<FormState> {
  await requireAdmin();
  await db.delete(turnTypes).where(eq(turnTypes.id, id));
  revalidate();
  return { ok: true };
}
