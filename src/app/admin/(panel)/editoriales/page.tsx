import { asc, count, eq } from "drizzle-orm";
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
    })
    .from(publishers)
    .leftJoin(products, eq(products.publisher, publishers.name))
    .groupBy(publishers.id)
    .orderBy(asc(publishers.name));

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Editoriales</h1>
        <p className="text-sm text-muted-foreground">
          El % de ganancia de cada editorial es el que aparece por defecto al cargar un
          producto (se puede cambiar en cada uno). Cambiarlo acá no modifica los productos
          ya cargados. Solo se puede borrar una editorial si no tiene productos.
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
