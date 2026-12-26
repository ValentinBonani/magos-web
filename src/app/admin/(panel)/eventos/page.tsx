import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { EventTypeBadge } from "@/components/event-type-badge";
import { buttonVariants } from "@/components/ui/button";
import { db } from "@/db";
import { events, eventTypes } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { formatLongDateTime } from "@/lib/format";

export default async function AdminEventsPage({ searchParams }: PageProps<"/admin/eventos">) {
  await requireAdmin();
  const params = await searchParams;
  const rows = await db
    .select({
      id: events.id,
      title: events.title,
      startsAt: events.startsAt,
      typeName: eventTypes.name,
      typeColor: eventTypes.color,
    })
    .from(events)
    .leftJoin(eventTypes, eq(events.typeId, eventTypes.id))
    .orderBy(desc(events.startsAt));
  const saved = Number(params.guardado);
  const now = new Date();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Eventos y mesas</h1>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/eventos/tipos" className={buttonVariants({ variant: "outline" })}>
            Tipos de evento
          </Link>
          <Link href="/admin/eventos/nuevo" className={buttonVariants()}>
            + Nuevo evento
          </Link>
        </div>
      </div>
      {params.guardado && (
        <p className="rounded-lg bg-primary/10 px-3 py-2 text-sm">
          {saved > 1 ? `Se crearon ${saved} eventos, uno por semana.` : "Evento guardado."}
        </p>
      )}
      {params.borrado && <p className="rounded-lg bg-muted px-3 py-2 text-sm">Evento borrado.</p>}

      {rows.length === 0 ? (
        <p className="py-12 text-center text-muted-foreground">
          Todavía no cargaste eventos. Aparecen en la sección Eventos y mesas de la tienda.
        </p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {rows.map((e) => (
            <li key={e.id}>
              <Link href={`/admin/eventos/${e.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2 hover:bg-muted/50">
                <span className="font-medium">{e.title}</span>
                <span className="text-sm text-muted-foreground first-letter:uppercase">{formatLongDateTime(e.startsAt)}</span>
                {e.typeName && e.typeColor && <EventTypeBadge name={e.typeName} color={e.typeColor} />}
                {e.startsAt < now && <span className="ml-auto text-xs text-muted-foreground">Pasado</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
