"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { events, eventTypes } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { uniqueEventSlug } from "@/lib/events";
import { fromArgentinaInputValue } from "@/lib/format";
import { MAX_WEEKS } from "./constants";
import { PRODUCT_IMAGES_BUCKET } from "@/lib/storage";
import { createAdminClient } from "@/lib/supabase/admin";

export type EventFormState = { error?: string; fieldErrors?: Partial<Record<string, string>> };

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Máximo ${max} caracteres.`)
    .transform((v) => v || null);

const optionalInt = (min: number, max: number, message: string) =>
  z
    .string()
    .trim()
    .transform((v, ctx) => {
      if (!v) return null;
      const n = Number(v);
      if (!Number.isInteger(n) || n < min || n > max) ctx.addIssue({ code: "custom", message });
      return n;
    });

const schema = z.object({
  typeId: z.uuid("Elegí el tipo de evento."),
  gameSystem: optionalText(80),
  host: optionalText(80),
  seats: optionalInt(1, 1000, "Tiene que ser un número entero desde 1."),
  price: optionalInt(0, 100_000_000, "Tiene que ser un número entero, sin centavos."),
  title: z.string().trim().min(2, "El título es obligatorio.").max(120, "Título muy largo."),
  description: z.string().trim().min(1, "La descripción es obligatoria.").max(5000),
  startsAt: z.string().transform((v, ctx) => {
    const date = fromArgentinaInputValue(v);
    if (!date) ctx.addIssue({ code: "custom", message: "Elegí la fecha y la hora." });
    return date ?? new Date(0);
  }),
  images: z.array(z.string().regex(/^[0-9a-f-]{36}\.webp$/)).max(1),
});

// Cantidad de fechas al crear (una por semana). Sin repetición: 1.
const weeksSchema = z.coerce.number().int().min(1).max(MAX_WEEKS);

function parse(formData: FormData) {
  let images: unknown = [];
  try {
    images = JSON.parse(String(formData.get("images") ?? "[]"));
  } catch {}
  return schema.safeParse({
    typeId: formData.get("typeId"),
    gameSystem: formData.get("gameSystem") ?? "",
    host: formData.get("host") ?? "",
    seats: formData.get("seats") ?? "",
    price: formData.get("price") ?? "",
    title: formData.get("title"),
    description: formData.get("description"),
    startsAt: formData.get("startsAt"),
    images,
  });
}

function validationError(error: z.ZodError): EventFormState {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) fieldErrors[String(issue.path[0] ?? "form")] ??= issue.message;
  return { error: "Revisá los campos marcados.", fieldErrors };
}

async function typeExists(id: string) {
  const [row] = await db.select({ id: eventTypes.id }).from(eventTypes).where(eq(eventTypes.id, id));
  return Boolean(row);
}

const missingType: EventFormState = {
  error: "Revisá los campos marcados.",
  fieldErrors: { typeId: "Ese tipo ya no existe. Recargá la página y elegí otro." },
};

// Llamar después de guardar o borrar: los eventos repetidos comparten la foto, así que
// solo se borra si ya no la usa ninguno.
async function removeImageIfUnused(path: string | null | undefined) {
  if (!path) return;
  const [used] = await db.select({ id: events.id }).from(events).where(eq(events.imagePath, path)).limit(1);
  if (!used) await createAdminClient().storage.from(PRODUCT_IMAGES_BUCKET).remove([path]);
}

export async function createEvent(_prev: EventFormState, formData: FormData): Promise<EventFormState> {
  await requireAdmin();
  const parsed = parse(formData);
  if (!parsed.success) return validationError(parsed.error);
  const weeks = weeksSchema.safeParse(formData.get("weeks") ?? 1);
  if (!weeks.success) {
    return {
      error: "Revisá los campos marcados.",
      fieldErrors: { weeks: `Tiene que ser un número entre 1 y ${MAX_WEEKS}.` },
    };
  }
  const { images, ...data } = parsed.data;
  if (!(await typeExists(data.typeId))) return missingType;

  // Argentina no cambia la hora: sumar semanas exactas mantiene el mismo horario.
  const rows = await Promise.all(
    Array.from({ length: weeks.data }, async (_, i) => {
      const startsAt = new Date(data.startsAt.getTime() + i * WEEK_MS);
      return {
        ...data,
        startsAt,
        slug: await uniqueEventSlug(data.title, startsAt),
        imagePath: images[0] ?? null,
      };
    }),
  );
  await db.insert(events).values(rows);
  revalidatePath("/eventos");
  redirect(`/admin/eventos?guardado=${rows.length}`);
}

export async function updateEvent(id: string, _prev: EventFormState, formData: FormData): Promise<EventFormState> {
  await requireAdmin();
  const parsed = parse(formData);
  if (!parsed.success) return validationError(parsed.error);
  const { images, ...data } = parsed.data;
  if (!(await typeExists(data.typeId))) return missingType;
  const [current] = await db.select({ imagePath: events.imagePath }).from(events).where(eq(events.id, id));
  if (!current) return { error: "El evento ya no existe." };
  const imagePath = images[0] ?? null;
  await db.update(events).set({ ...data, imagePath }).where(eq(events.id, id));
  if (current.imagePath !== imagePath) await removeImageIfUnused(current.imagePath);
  revalidatePath("/eventos");
  redirect("/admin/eventos?guardado=1");
}

export async function deleteEvent(id: string) {
  await requireAdmin();
  if (!z.uuid().safeParse(id).success) return;
  const [deleted] = await db.delete(events).where(eq(events.id, id)).returning({ imagePath: events.imagePath });
  await removeImageIfUnused(deleted?.imagePath);
  revalidatePath("/eventos");
  redirect("/admin/eventos?borrado=1");
}
