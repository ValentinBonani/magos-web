import { eq } from "drizzle-orm";
import { CalendarDays, MapPin, MessageCircle } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { EventTypeBadge } from "@/components/event-type-badge";
import { buttonVariants } from "@/components/ui/button";
import { db } from "@/db";
import { events, eventTypes } from "@/db/schema";
import { eventDetails, isUpcoming } from "@/lib/events";
import { formatLongDateTime } from "@/lib/format";
import { mapsUrl, SITE, whatsappUrl } from "@/lib/site";
import { productImageUrl } from "@/lib/storage";

const getEvent = cache(async (slug: string) => {
  const [row] = await db
    .select({ event: events, type: eventTypes })
    .from(events)
    .leftJoin(eventTypes, eq(events.typeId, eventTypes.id))
    .where(eq(events.slug, slug))
    .limit(1);
  return row;
});

export async function generateMetadata({ params }: PageProps<"/eventos/[slug]">): Promise<Metadata> {
  const row = await getEvent((await params).slug);
  if (!row) return {};
  const { event } = row;
  const description = event.description.replace(/\s+/g, " ").slice(0, 160);
  return {
    title: `${event.title} — Eventos y mesas — Magos del Sur`,
    description,
    openGraph: {
      title: event.title,
      description,
      images: event.imagePath ? [productImageUrl(event.imagePath)] : undefined,
    },
  };
}

export default async function EventPage({ params }: PageProps<"/eventos/[slug]">) {
  // "Próximo" o "pasado" depende de la hora: se arma en cada visita.
  await connection();
  const row = await getEvent((await params).slug);
  if (!row) notFound();
  const { event, type } = row;
  const details = eventDetails(event);
  const upcoming = isUpcoming(event.startsAt);

  return (
    <article className="mx-auto max-w-3xl space-y-6">
      <Link href="/eventos" className="text-sm text-muted-foreground hover:text-foreground">
        ← Eventos y mesas
      </Link>

      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          {type && <EventTypeBadge name={type.name} color={type.color} />}
          {!upcoming && (
            <span className="inline-block rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
              Evento pasado
            </span>
          )}
        </div>
        <h1 className="text-3xl font-semibold sm:text-4xl">{event.title}</h1>
        <p className="flex items-center gap-2 font-medium text-primary">
          <CalendarDays className="size-5 shrink-0" aria-hidden="true" />
          <span className="first-letter:uppercase">{formatLongDateTime(event.startsAt)} hs</span>
        </p>
      </header>

      {details.length > 0 && (
        <dl className="flex flex-wrap gap-x-8 gap-y-3 rounded-2xl border bg-card px-5 py-4">
          {details.map((d) => (
            <div key={d.label}>
              <dt className="text-sm text-muted-foreground">{d.label}</dt>
              <dd className="font-medium">{d.value}</dd>
            </div>
          ))}
        </dl>
      )}

      {event.imagePath && (
        // La foto entera (suelen ser flyers, a veces verticales), sin recortar.
        <div className="overflow-hidden rounded-2xl border bg-muted">
          <Image
            src={productImageUrl(event.imagePath)}
            alt={event.title}
            width={1600}
            height={1600}
            priority
            sizes="(min-width: 768px) 768px, 100vw"
            className="h-auto max-h-[80vh] w-full object-contain"
          />
        </div>
      )}

      <div className="text-lg leading-relaxed whitespace-pre-line">{event.description}</div>

      {upcoming && (
        <aside className="space-y-3 rounded-2xl border bg-card p-5">
          <p className="flex items-start gap-2">
            <MapPin className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
            <span>
              <span className="font-medium">{SITE.name}</span> · {SITE.address}, {SITE.city}
              {" · "}
              <a href={mapsUrl} target="_blank" rel="noopener" className="text-primary hover:underline">
                Ver en el mapa
              </a>
            </span>
          </p>
          <a
            href={whatsappUrl(`¡Hola! Quería consultar por el evento "${event.title}".`)}
            target="_blank"
            rel="noopener"
            className={buttonVariants({ size: "lg" })}
          >
            <MessageCircle className="size-4" aria-hidden="true" />
            Consultar por WhatsApp
          </a>
        </aside>
      )}
    </article>
  );
}
