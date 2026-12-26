import { asc, count, eq } from "drizzle-orm";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { db } from "@/db";
import { events, eventTypes } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { EventTypeRow, NewEventTypeForm } from "./type-forms";

export default async function EventTypesPage() {
  await requireAdmin();
  const rows = await db
    .select({ id: eventTypes.id, name: eventTypes.name, color: eventTypes.color, eventCount: count(events.id) })
    .from(eventTypes)
    .leftJoin(events, eq(events.typeId, eventTypes.id))
    .groupBy(eventTypes.id)
    .orderBy(asc(eventTypes.createdAt));

  return (
    <div className="max-w-xl space-y-6">
      <div className="space-y-1">
        <Link href="/admin/eventos" className="text-sm text-muted-foreground hover:text-foreground">
          ← Eventos y mesas
        </Link>
        <h1 className="text-2xl font-semibold">Tipos de evento</h1>
        <p className="text-sm text-muted-foreground">
          Sirven para filtrar el calendario de la tienda; el color es el del puntito que los distingue. Solo se puede
          borrar un tipo si no tiene eventos.
        </p>
      </div>
      <Card>
        <CardContent className="space-y-3">
          <ul className="space-y-2">
            {rows.map((t) => (
              <EventTypeRow key={t.id} {...t} />
            ))}
          </ul>
          <NewEventTypeForm />
        </CardContent>
      </Card>
    </div>
  );
}
