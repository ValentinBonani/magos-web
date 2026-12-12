import { Card, CardContent } from "@/components/ui/card";
import { db } from "@/db";
import { consumables } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { compareNames } from "@/lib/play-tables";
import { ConsumableRow, NewConsumableForm } from "./consumable-forms";

export default async function ConsumablesPage() {
  await requireAdmin();

  const rows = await db
    .select({ id: consumables.id, name: consumables.name, price: consumables.price, cost: consumables.cost })
    .from(consumables);
  rows.sort(compareNames);

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Consumibles</h1>
        <p className="text-sm text-muted-foreground">
          Bebidas, café, medialunas y demás. Se venden en las mesas y en el mostrador, sin
          descuento por medio de pago, y no aparecen en la web. El costo es opcional: sirve
          para calcular la ganancia en Estadísticas. Cada variante va aparte (café chico, café
          grande).
        </p>
      </div>
      <Card>
        <CardContent className="space-y-3">
          {rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">Todavía no hay consumibles.</p>
          ) : (
            <>
              <div className="flex gap-2 text-xs text-muted-foreground">
                <span className="flex-1">Nombre</span>
                <span className="w-24 text-right">Precio</span>
                <span className="w-24 text-right">Costo</span>
                <span className="w-[7.5rem]" />
              </div>
              <ul className="divide-y">
                {rows.map((c) => (
                  <ConsumableRow key={c.id} {...c} />
                ))}
              </ul>
            </>
          )}
          <NewConsumableForm />
        </CardContent>
      </Card>
    </div>
  );
}
