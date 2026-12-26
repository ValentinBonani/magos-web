"use server";

import { and, eq, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { events, eventTypes } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";

export type EventTypeState = { error?: string; ok?: boolean };

const schema = z.object({
  name: z.string().trim().min(2, "El nombre es muy corto.").max(40, "El nombre es muy largo."),
  color: z.string().regex(/^#[0-9a-f]{6}$/i, "Color inválido."),
});

function parse(formData: FormData) {
  return schema.safeParse({ name: formData.get("name"), color: formData.get("color") });
}

// "mesa de rol" y "Mesa de Rol" cuentan como el mismo nombre.
async function nameTaken(name: string, exceptId?: string) {
  const [row] = await db
    .select({ id: eventTypes.id })
    .from(eventTypes)
    .where(and(sql`lower(${eventTypes.name}) = lower(${name})`, exceptId ? ne(eventTypes.id, exceptId) : undefined))
    .limit(1);
  return Boolean(row);
}

function revalidate() {
  revalidatePath("/admin/eventos", "layout");
  revalidatePath("/eventos", "layout");
}

export async function createEventType(_prev: EventTypeState, formData: FormData): Promise<EventTypeState> {
  await requireAdmin();
  const parsed = parse(formData);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (await nameTaken(parsed.data.name)) return { error: "Ya existe un tipo con ese nombre." };
  await db.insert(eventTypes).values(parsed.data);
  revalidate();
  return { ok: true };
}

export async function updateEventType(
  id: string,
  _prev: EventTypeState,
  formData: FormData,
): Promise<EventTypeState> {
  await requireAdmin();
  if (!z.uuid().safeParse(id).success) return { error: "El tipo ya no existe." };
  const parsed = parse(formData);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (await nameTaken(parsed.data.name, id)) return { error: "Ya existe un tipo con ese nombre." };
  await db.update(eventTypes).set(parsed.data).where(eq(eventTypes.id, id));
  revalidate();
  return { ok: true };
}

export async function deleteEventType(id: string): Promise<EventTypeState> {
  await requireAdmin();
  if (!z.uuid().safeParse(id).success) return { error: "El tipo ya no existe." };
  const [used] = await db.select({ id: events.id }).from(events).where(eq(events.typeId, id)).limit(1);
  if (used) return { error: "No se puede borrar: tiene eventos. Cambiales el tipo primero." };
  await db.delete(eventTypes).where(eq(eventTypes.id, id));
  revalidate();
  return { ok: true };
}
