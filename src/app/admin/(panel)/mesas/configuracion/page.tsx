import { asc } from "drizzle-orm";
import { Card, CardContent } from "@/components/ui/card";
import { db } from "@/db";
import { playTables, turnTypes } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { compareNames } from "@/lib/play-tables";
import { NewTableForm, NewTurnTypeForm, TableRow, TurnTypeRow } from "./forms";

export default async function TablesSettingsPage() {
  await requireAdmin();

  const [tables, turns] = await Promise.all([
    db.select({ id: playTables.id, name: playTables.name }).from(playTables),
    db
      .select({ id: turnTypes.id, name: turnTypes.name, minutes: turnTypes.minutes, price: turnTypes.price })
      .from(turnTypes)
      .orderBy(asc(turnTypes.minutes), asc(turnTypes.price)),
  ]);
  tables.sort(compareNames);

  return (
    <div className="max-w-2xl space-y-8">
      <div className="space-y-4">
        <div>
          <h1 className="text-2xl font-semibold">Mesas</h1>
          <p className="text-sm text-muted-foreground">
            Las mesas del local donde se juega con la ludoteca.
          </p>
        </div>
        <Card>
          <CardContent className="space-y-3">
            {tables.length === 0 ? (
              <p className="text-sm text-muted-foreground">Todavía no hay mesas.</p>
            ) : (
              <ul className="divide-y">
                {tables.map((t) => (
                  <TableRow key={t.id} {...t} />
                ))}
              </ul>
            )}
            <NewTableForm />
          </CardContent>
        </Card>
      </div>

      <div className="space-y-4">
        <div>
          <h2 className="text-xl font-semibold">Tipos de turno</h2>
          <p className="text-sm text-muted-foreground">
            Precio por persona. Cambiar un precio vale para los turnos que se carguen de acá en
            adelante.
          </p>
        </div>
        <Card>
          <CardContent className="space-y-3">
            {turns.length === 0 ? (
              <p className="text-sm text-muted-foreground">Todavía no hay tipos de turno.</p>
            ) : (
              <ul className="divide-y">
                {turns.map((t) => (
                  <TurnTypeRow key={t.id} {...t} />
                ))}
              </ul>
            )}
            <NewTurnTypeForm />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
