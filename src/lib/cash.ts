import { and, asc, desc, eq, gte, lt, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  cashMovements,
  cashShifts,
  fundAccounts,
  orderPayments,
  orders,
  sessionPayments,
  tableSessions,
  type CashMovementKind,
  type PaymentMethod,
} from "@/db/schema";

// Caja del local: turnos de apertura y cierre. Lo que "debería haber" se calcula con los
// cobros del local en la ventana del turno (desde que se abrió hasta que se cerró, o
// hasta ahora si sigue abierto):
// - ventas del Mostrador (no anuladas), por la hora en que se registraron (cada medio de
//   pago por separado);
// - pagos de las mesas (de mesas no anuladas), por la hora en que se cargaron;
// - pedidos web en efectivo, por la hora en que se entregaron (ahí se cobran);
// más la apertura y los ingresos, menos los retiros.

export class CashError extends Error {}

export type CashShift = typeof cashShifts.$inferSelect;
export type CashMovement = typeof cashMovements.$inferSelect;

export type CashSource = "mostrador" | "mesas" | "web";

// Un cobro hecho en el local (cualquier medio de pago, menos gift card: esa plata entró al
// venderla).
export type CashEvent = { at: Date; source: CashSource; method: PaymentMethod; amount: number; label: string; href: string };

export async function cashEvents(from: Date, to: Date): Promise<CashEvent[]> {
  const [counter, web, tables] = await Promise.all([
    // Ventas del mostrador: una parte por medio de pago (se pueden pagar con varios).
    db
      .select({ id: orders.id, number: orders.number, at: orders.paidAt, method: orderPayments.method, amount: orderPayments.amount })
      .from(orderPayments)
      .innerJoin(orders, eq(orders.id, orderPayments.orderId))
      .where(
        and(
          eq(orders.channel, "mostrador"),
          eq(orders.status, "entregado"),
          ne(orderPayments.method, "giftcard"),
          gte(orders.paidAt, from),
          lt(orders.paidAt, to),
        ),
      ),
    db
      .select({
        id: orders.id,
        number: orders.number,
        at: orders.paidAt,
        method: orders.paymentMethod,
        amount: sql<number>`${orders.total} - ${orders.giftCardAmount}`,
      })
      .from(orders)
      .where(
        and(
          eq(orders.channel, "web"),
          eq(orders.paymentMethod, "efectivo"),
          eq(orders.status, "entregado"),
          gte(orders.paidAt, from),
          lt(orders.paidAt, to),
        ),
      ),
    db
      .select({
        at: sessionPayments.createdAt,
        method: sessionPayments.method,
        amount: sessionPayments.amount,
        tableId: tableSessions.tableId,
        sessionId: tableSessions.id,
        status: tableSessions.status,
        tableName: tableSessions.tableName,
      })
      .from(sessionPayments)
      .innerJoin(tableSessions, eq(tableSessions.id, sessionPayments.sessionId))
      .where(
        and(
          ne(tableSessions.status, "anulada"),
          ne(sessionPayments.method, "giftcard"),
          gte(sessionPayments.createdAt, from),
          lt(sessionPayments.createdAt, to),
        ),
      ),
  ]);

  return [
    ...counter.map((o) => ({
      at: o.at!,
      source: "mostrador" as const,
      method: o.method,
      amount: o.amount,
      label: `Venta #${o.number}`,
      href: `/admin/pedidos/${o.id}`,
    })),
    ...web.map((o) => ({
      at: o.at!,
      source: "web" as const,
      method: o.method,
      amount: o.amount,
      label: `Pedido web #${o.number}`,
      href: `/admin/pedidos/${o.id}`,
    })),
    ...tables.map((p) => ({
      at: p.at,
      source: "mesas" as const,
      method: p.method,
      amount: p.amount,
      label: p.tableName,
      href:
        p.status === "abierta" && p.tableId ? `/admin/mesas/${p.tableId}` : `/admin/mesas/historial/${p.sessionId}`,
    })),
  ].sort((a, b) => a.at.getTime() - b.at.getTime());
}

export type ShiftSummary = {
  cashBySource: Record<CashSource, number>;
  cashSales: number;
  ingresos: number;
  retiros: number;
  expected: number;
  // Referencia: lo cobrado con otros medios en el local.
  transferencia: number;
  tarjeta: number;
};

export function summarize(openingAmount: number, events: CashEvent[], movements: { kind: CashMovementKind; amount: number }[]): ShiftSummary {
  const cashBySource: Record<CashSource, number> = { mostrador: 0, mesas: 0, web: 0 };
  let transferencia = 0;
  let tarjeta = 0;
  for (const e of events) {
    if (e.method === "efectivo") cashBySource[e.source] += e.amount;
    else if (e.method === "transferencia") transferencia += e.amount;
    else if (e.method === "tarjeta") tarjeta += e.amount;
  }
  const cashSales = cashBySource.mostrador + cashBySource.mesas + cashBySource.web;
  const ingresos = movements.filter((m) => m.kind === "ingreso").reduce((s, m) => s + m.amount, 0);
  const retiros = movements.filter((m) => m.kind === "retiro").reduce((s, m) => s + m.amount, 0);
  return {
    cashBySource,
    cashSales,
    ingresos,
    retiros,
    expected: openingAmount + cashSales + ingresos - retiros,
    transferencia,
    tarjeta,
  };
}

export async function getShiftDetail(shift: CashShift, now = new Date()) {
  const [events, movements] = await Promise.all([
    cashEvents(shift.openedAt, shift.closedAt ?? now),
    db.select().from(cashMovements).where(eq(cashMovements.shiftId, shift.id)).orderBy(asc(cashMovements.createdAt)),
  ]);
  return { shift, events, movements, summary: summarize(shift.openingAmount, events, movements) };
}

export async function getOpenShift() {
  const [shift] = await db.select().from(cashShifts).where(eq(cashShifts.status, "abierta")).limit(1);
  return shift ?? null;
}

// Lo que quedó en la caja en el último cierre (lo contado menos lo que se llevó
// alguien): es lo que se propone al abrir.
export async function lastCountedAmount() {
  const [last] = await db
    .select({ counted: cashShifts.countedAmount, taken: cashShifts.takenAmount })
    .from(cashShifts)
    .where(eq(cashShifts.status, "cerrada"))
    .orderBy(desc(cashShifts.closedAt))
    .limit(1);
  return last ? (last.counted ?? 0) - (last.taken ?? 0) : null;
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function assertAccount(tx: Tx, accountId: string | null) {
  if (!accountId) return;
  const [account] = await tx.select({ id: fundAccounts.id }).from(fundAccounts).where(eq(fundAccounts.id, accountId)).limit(1);
  if (!account) throw new CashError("Cuenta inválida. Recargá la página.");
}

export async function openShift(openingAmount: number, note: string) {
  return db.transaction(async (tx) => {
    const [open] = await tx.select({ id: cashShifts.id }).from(cashShifts).where(eq(cashShifts.status, "abierta")).limit(1);
    if (open) throw new CashError("La caja ya está abierta.");
    const [shift] = await tx.insert(cashShifts).values({ openingAmount, openingNote: note }).returning();
    return shift;
  });
}

async function lockOpenShift(tx: Tx, shiftId: string) {
  const [shift] = await tx.select().from(cashShifts).where(eq(cashShifts.id, shiftId)).for("update");
  if (!shift || shift.status !== "abierta") throw new CashError("La caja ya no está abierta. Recargá la página.");
  return shift;
}

// accountId: quién se lleva la plata (retiro) o la pone (ingreso); mueve su cuenta.
export async function addMovement(
  shiftId: string,
  kind: CashMovementKind,
  amount: number,
  reason: string,
  accountId: string | null = null,
) {
  await db.transaction(async (tx) => {
    await lockOpenShift(tx, shiftId);
    await assertAccount(tx, accountId);
    await tx.insert(cashMovements).values({ shiftId, kind, amount, reason, accountId });
  });
}

export async function deleteMovement(movementId: string) {
  await db.transaction(async (tx) => {
    const [movement] = await tx.select().from(cashMovements).where(eq(cashMovements.id, movementId)).limit(1);
    if (!movement) return;
    await lockOpenShift(tx, movement.shiftId);
    await tx.delete(cashMovements).where(eq(cashMovements.id, movementId));
  });
}

// Cierra el turno: guarda lo que debería haber en este momento y lo contado. taken: el
// efectivo que se lleva alguien al cerrar (suma en su cuenta); el resto queda en la caja.
export async function closeShift(
  shiftId: string,
  countedAmount: number,
  note: string,
  taken: { amount: number; accountId: string } | null = null,
) {
  if (taken && (taken.amount <= 0 || taken.amount > countedAmount)) {
    throw new CashError("No se puede llevar más de lo contado.");
  }
  return db.transaction(async (tx) => {
    const shift = await lockOpenShift(tx, shiftId);
    await assertAccount(tx, taken?.accountId ?? null);
    const closedAt = new Date();
    const [events, movements] = await Promise.all([
      cashEvents(shift.openedAt, closedAt),
      tx.select().from(cashMovements).where(eq(cashMovements.shiftId, shiftId)),
    ]);
    const { expected } = summarize(shift.openingAmount, events, movements);
    const [closed] = await tx
      .update(cashShifts)
      .set({
        status: "cerrada",
        closedAt,
        expectedAmount: expected,
        countedAmount,
        closingNote: note,
        takenAmount: taken?.amount ?? null,
        takenAccountId: taken?.accountId ?? null,
      })
      .where(eq(cashShifts.id, shiftId))
      .returning();
    return closed;
  });
}

// Día de Argentina "AAAA-MM-DD": turnos abiertos ese día y cobros que no cayeron en
// ningún turno ("fuera de turno").
export async function dayCash(day: string, nextDay: string, now = new Date()) {
  const from = new Date(`${day}T00:00:00-03:00`);
  const to = new Date(`${nextDay}T00:00:00-03:00`);
  const shifts = await db
    .select()
    .from(cashShifts)
    .where(and(gte(cashShifts.openedAt, from), lt(cashShifts.openedAt, to)))
    .orderBy(asc(cashShifts.openedAt));
  const [details, events] = await Promise.all([
    Promise.all(shifts.map((s) => getShiftDetail(s, now))),
    cashEvents(from, to),
  ]);
  const inShift = (e: CashEvent) =>
    shifts.some((s) => e.at >= s.openedAt && e.at < (s.closedAt ?? now));
  const outside = events.filter((e) => !inShift(e));
  return { shifts: details, outside, outsideSummary: summarize(0, outside, []) };
}
