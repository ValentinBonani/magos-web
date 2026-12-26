import { asc, count, eq, sql } from "drizzle-orm";
import { Card, CardContent } from "@/components/ui/card";
import { db } from "@/db";
import { products, publishers } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { NewPublisherForm, PublisherRow } from "./publisher-forms";

export default async function PublishersPage() {
  await requireAdmin();

  const rows = await db
    .select({
      id: publishers.id,
      name: publishers.name,
      marginPercent: publishers.marginPercent,
      productCount: count(products.id),
      // Con costo: a los que se les puede recalcular el precio.
      pricedCount: count(products.cost),
      // De esos, los que tienen un % distinto al de la editorial (cambiado a mano).
      customCount: sql<number>`count(*) filter (where ${products.cost} is not null and ${products.marginPercent} is distinct from ${publishers.marginPercent})`.mapWith(Number),
    })
    .from(publishers)
    .leftJoin(products, eq(products.publisher, publishers.name))
    .groupBy(publishers.id)
    .orderBy(asc(publishers.name));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Editoriales</h1>
        <p className="text-sm text-muted-foreground">
          El % de ganancia de cada editorial es el que aparece por defecto al cargar un
          producto (se puede cambiar en cada uno). Al cambiarlo acá, te preguntamos
          si querés aplicarlo también a los productos ya cargados. Solo se puede borrar una editorial si no tiene productos.
        </p>
      </div>
      <Card>
        <CardContent className="space-y-3">
          {rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">Todavía no hay editoriales.</p>
          ) : (
            <ul className="divide-y">
              {rows.map((p) => (
                <PublisherRow key={p.id} {...p} />
              ))}
            </ul>
          )}
          <NewPublisherForm />
        </CardContent>
      </Card>
    </div>
  );
}
