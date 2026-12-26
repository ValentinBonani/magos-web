import { eq, like, or } from "drizzle-orm";
import { db } from "@/db";
import { events, type Event } from "@/db/schema";
import { formatPrice, toArgentinaInputValue } from "@/lib/format";
import { slugify } from "@/lib/slug";

// Un evento sigue como "próximo" hasta 6 horas después de empezar (no tiene hora de fin).
export const STILL_UPCOMING_MS = 6 * 60 * 60 * 1000;

export function isUpcoming(startsAt: Date) {
  return startsAt.getTime() >= Date.now() - STILL_UPCOMING_MS;
}

// Los datos opcionales que tenga cargados, para mostrar en la miniatura y en su página.
export function eventDetails(event: Pick<Event, "gameSystem" | "host" | "seats" | "price">) {
  const details: { label: string; value: string }[] = [];
  if (event.gameSystem) details.push({ label: "Sistema", value: event.gameSystem });
  if (event.host) details.push({ label: "Dirige", value: event.host });
  if (event.seats !== null) details.push({ label: "Cupos", value: String(event.seats) });
  if (event.price !== null) {
    details.push({ label: "Precio", value: event.price === 0 ? "Gratis" : formatPrice(event.price) });
  }
  return details;
}

// "Torneo Commander" del 14/12/2026 -> "torneo-commander-2026-12-14" (-2, -3... si ya existe).
export async function uniqueEventSlug(title: string, startsAt: Date) {
  const base = `${slugify(title) || "evento"}-${toArgentinaInputValue(startsAt).slice(0, 10)}`;
  const taken = new Set(
    (
      await db
        .select({ slug: events.slug })
        .from(events)
        .where(or(eq(events.slug, base), like(events.slug, `${base}-%`)))
    ).map((r) => r.slug),
  );
  let slug = base;
  for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
  return slug;
}
