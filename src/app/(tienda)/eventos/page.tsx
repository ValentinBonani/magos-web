import { and, asc, eq, gte, lt } from "drizzle-orm";
import type { Metadata } from "next";
import { connection } from "next/server";
import { db } from "@/db";
import { events, eventTypes } from "@/db/schema";
import { eventDetails } from "@/lib/events";
import { formatTime, fromArgentinaInputValue, toArgentinaInputValue } from "@/lib/format";
import { instagramUrl, SITE } from "@/lib/site";
import { productImageUrl } from "@/lib/storage";
import { EventCalendar } from "./event-calendar";

export const metadata: Metadata = { title: "Eventos y mesas — Magos del Sur" };

// "2026-12" + 1 -> "2027-01"
function addMonths(month: string, n: number) {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
}

async function getCalendar() {
  // Se arma en cada visita: el día y el mes actuales dependen de la hora.
  await connection();
  const today = toArgentinaInputValue(new Date()).slice(0, 10);
  const month = today.slice(0, 7);
  const months = [month, addMonths(month, 1)];
  const from = fromArgentinaInputValue(`${month}-01T00:00`)!;
  const to = fromArgentinaInputValue(`${addMonths(month, 2)}-01T00:00`)!;

  const [rows, types] = await Promise.all([
    db
      .select({ event: events, type: eventTypes })
      .from(events)
      .leftJoin(eventTypes, eq(events.typeId, eventTypes.id))
      .where(and(gte(events.startsAt, from), lt(events.startsAt, to)))
      .orderBy(asc(events.startsAt)),
    db
      .select({ id: eventTypes.id, name: eventTypes.name, color: eventTypes.color })
      .from(eventTypes)
      .orderBy(asc(eventTypes.createdAt)),
  ]);

  return {
    today,
    months,
    types,
    events: rows.map(({ event, type }) => ({
      slug: event.slug,
      title: event.title,
      day: toArgentinaInputValue(event.startsAt).slice(0, 10),
      time: formatTime(event.startsAt),
      imageUrl: event.imagePath ? productImageUrl(event.imagePath) : null,
      type: type && { id: type.id, name: type.name, color: type.color },
      details: eventDetails(event),
    })),
  };
}

export default async function EventsPage() {
  const calendar = await getCalendar();

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="space-y-1">
        <h1 className="text-3xl font-semibold">Eventos y mesas</h1>
        <p className="text-muted-foreground">
          {calendar.events.length > 0 ? (
            "Los días en violeta tienen algo programado: elegí uno para ver qué hay."
          ) : (
            <>
              Por ahora no hay nada programado para estos dos meses. Seguinos en{" "}
              <a href={instagramUrl} target="_blank" rel="noopener" className="text-primary hover:underline">
                Instagram (@{SITE.instagram})
              </a>{" "}
              para enterarte de lo próximo.
            </>
          )}
        </p>
      </div>
      <EventCalendar {...calendar} />
    </div>
  );
}
