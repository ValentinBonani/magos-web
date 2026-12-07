import { eq, like, or } from "drizzle-orm";
import { db } from "@/db";
import { events } from "@/db/schema";
import { toArgentinaInputValue } from "@/lib/format";
import { slugify } from "@/lib/slug";

// Un evento sigue como "próximo" hasta 6 horas después de empezar (no tiene hora de fin).
export const STILL_UPCOMING_MS = 6 * 60 * 60 * 1000;

export function isUpcoming(startsAt: Date) {
  return startsAt.getTime() >= Date.now() - STILL_UPCOMING_MS;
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
