import Link from "next/link";
import { db } from "@/db";
import { playTables } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { compareNames, requestTime } from "@/lib/play-tables";
import { getOpenSessions } from "@/lib/table-sessions";
import { CashClosedBanner } from "../caja/closed-banner";
import { AutoRefresh } from "./clock";
import { TablesGrid } from "./tables-grid";

export default async function TablesPage() {
  await requireAdmin();
  const [tables, open] = await Promise.all([
    db.select({ id: playTables.id, name: playTables.name }).from(playTables),
    getOpenSessions(),
  ]);
  tables.sort(compareNames);

  const cards = tables.map((t) => {
    const session = open.find((s) => s.tableId === t.id);
    return {
      id: t.id,
      name: t.name,
      session: session && {
        name: session.name,
        startedAt: session.startedAt.getTime(),
        total: session.totals.total,
        pending: session.totals.pending,
        players: session.players.map((p) => ({ startedAt: p.startedAt.getTime(), minutes: p.minutes })),
      },
    };
  });

  return (
    <div className="space-y-6">
      <AutoRefresh seconds={60} />
      <CashClosedBanner />
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h1 className="text-2xl font-semibold">Mesas</h1>
        <Link href="/admin/mesas/historial" className="text-sm text-primary hover:underline">
          Historial
        </Link>
        <Link href="/admin/mesas/configuracion" className="text-sm text-primary hover:underline">
          Mesas y turnos
        </Link>
      </div>
      {cards.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No hay mesas cargadas. Agregalas en{" "}
          <Link href="/admin/mesas/configuracion" className="underline">
            Mesas y turnos
          </Link>
          .
        </p>
      ) : (
        <TablesGrid cards={cards} serverNow={requestTime()} />
      )}
    </div>
  );
}
