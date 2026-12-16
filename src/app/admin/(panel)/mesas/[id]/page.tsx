import { asc, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { consumables, playTables, turnTypes } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { compareNames, requestTime } from "@/lib/play-tables";
import { getOpenSessionId, getSessionDetail } from "@/lib/table-sessions";
import { CashClosedBanner } from "../../caja/closed-banner";
import { AutoRefresh } from "../clock";
import { SessionView } from "./session-view";
import { StartForm } from "./start-form";

export default async function TablePage({ params }: PageProps<"/admin/mesas/[id]">) {
  await requireAdmin();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const [[table], turns, menu, sessionId] = await Promise.all([
    db.select().from(playTables).where(eq(playTables.id, id)).limit(1),
    db
      .select({ id: turnTypes.id, name: turnTypes.name, minutes: turnTypes.minutes, price: turnTypes.price })
      .from(turnTypes)
      .orderBy(asc(turnTypes.minutes), asc(turnTypes.price)),
    db.select({ id: consumables.id, name: consumables.name, price: consumables.price }).from(consumables),
    getOpenSessionId(id),
  ]);
  if (!table) notFound();
  menu.sort(compareNames);
  const detail = sessionId ? await getSessionDetail(sessionId) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/admin/mesas" className="text-sm text-muted-foreground hover:underline">
          ← Mesas
        </Link>
        <h1 className="text-2xl font-semibold">{table.name}</h1>
        {!detail && <span className="text-sm text-muted-foreground">Libre</span>}
      </div>

      {detail ? (
        <>
          <AutoRefresh seconds={60} />
          <CashClosedBanner />
          <SessionView
            serverNow={requestTime()}
            session={{
              id: detail.session.id,
              name: detail.session.name,
              startedAt: detail.session.startedAt.getTime(),
            }}
            players={detail.players.map((p) => ({
              id: p.id,
              turnTypeId: p.turnTypeId,
              turnName: p.turnName,
              minutes: p.minutes,
              price: p.price,
              startedAt: p.startedAt.getTime(),
            }))}
            items={detail.items.map((i) => ({ id: i.id, name: i.name, unitPrice: i.unitPrice, quantity: i.quantity }))}
            payments={detail.payments.map((p) => ({
              id: p.id,
              method: p.method,
              amount: p.amount,
              createdAt: p.createdAt.getTime(),
            }))}
            totals={detail.totals}
            turns={turns}
            menu={menu}
          />
        </>
      ) : (
        <StartForm tableId={table.id} turns={turns} />
      )}
    </div>
  );
}
