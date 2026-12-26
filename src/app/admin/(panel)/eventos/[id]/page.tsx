import { asc, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { buttonVariants } from "@/components/ui/button";
import { db } from "@/db";
import { events, eventTypes } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { toArgentinaInputValue } from "@/lib/format";
import { updateEvent } from "../actions";
import { EventForm } from "../event-form";
import { DeleteEventButton } from "./delete-button";

export default async function EditEventPage({ params }: PageProps<"/admin/eventos/[id]">) {
  await requireAdmin();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [event] = await db.select().from(events).where(eq(events.id, id)).limit(1);
  if (!event) notFound();
  const types = await db.select().from(eventTypes).orderBy(asc(eventTypes.createdAt));

  return (
    <div className="max-w-2xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Editar evento</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/eventos/${event.slug}`}
            target="_blank"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Ver en la web
          </Link>
          <DeleteEventButton id={event.id} title={event.title} />
        </div>
      </div>
      <EventForm
        action={updateEvent.bind(null, event.id)}
        types={types}
        event={{ ...event, startsAt: toArgentinaInputValue(event.startsAt) }}
      />
    </div>
  );
}
