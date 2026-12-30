import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  consumables,
  playTables,
  sessionItems,
  sessionPayments,
  sessionPlayers,
  tableSessions,
  turnTypes,
  type CounterPaymentMethod,
} from "@/db/schema";
import { formatPrice } from "@/lib/format";
import { returnGiftCardUses, returnToGiftCard, spendGiftCard } from "@/lib/gift-cards";

// Lógica de las mesas de juego. Toda modificación de una sesión abierta va en una
// transacción que bloquea la sesión, así dos clics simultáneos no la dejan inconsistente.

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export class TableError extends Error {}

export type SessionPlayer = typeof sessionPlayers.$inferSelect;
export type SessionItem = typeof sessionItems.$inferSelect;
export type SessionPayment = typeof sessionPayments.$inferSelect;

export function playerEndsAt(p: { startedAt: Date; minutes: number }) {
  return new Date(p.startedAt.getTime() + p.minutes * 60_000);
}

export function sessionTotals(
  players: { price: number }[],
  items: { unitPrice: number; quantity: number }[],
  payments: { amount: number }[],
) {
  const turns = players.reduce((sum, p) => sum + p.price, 0);
  const consumed = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  const total = turns + consumed;
  const paid = payments.reduce((sum, p) => sum + p.amount, 0);
  return { turns, consumed, total, paid, pending: total - paid };
}

// ---------- Lectura ----------

export async function getSessionDetail(sessionId: string) {
  const [session] = await db.select().from(tableSessions).where(eq(tableSessions.id, sessionId)).limit(1);
  if (!session) return null;
  const [players, items, payments] = await Promise.all([
    db.select().from(sessionPlayers).where(eq(sessionPlayers.sessionId, sessionId)).orderBy(asc(sessionPlayers.startedAt), asc(sessionPlayers.id)),
    db.select().from(sessionItems).where(eq(sessionItems.sessionId, sessionId)).orderBy(asc(sessionItems.createdAt)),
    db.select().from(sessionPayments).where(eq(sessionPayments.sessionId, sessionId)).orderBy(asc(sessionPayments.createdAt)),
  ]);
  return { session, players, items, payments, totals: sessionTotals(players, items, payments) };
}

export async function getOpenSessionId(tableId: string) {
  const [row] = await db
    .select({ id: tableSessions.id })
    .from(tableSessions)
    .where(and(eq(tableSessions.tableId, tableId), eq(tableSessions.status, "abierta")))
    .limit(1);
  return row?.id ?? null;
}

// Para la grilla: las sesiones abiertas con sus personas, total y pagado.
export async function getOpenSessions() {
  const sessions = await db.select().from(tableSessions).where(eq(tableSessions.status, "abierta"));
  if (sessions.length === 0) return [];
  const ids = sessions.map((s) => s.id);
  const [players, items, payments] = await Promise.all([
    db.select().from(sessionPlayers).where(inArray(sessionPlayers.sessionId, ids)),
    db.select().from(sessionItems).where(inArray(sessionItems.sessionId, ids)),
    db.select().from(sessionPayments).where(inArray(sessionPayments.sessionId, ids)),
  ]);
  return sessions.map((s) => {
    const own = players.filter((p) => p.sessionId === s.id);
    return {
      ...s,
      players: own,
      totals: sessionTotals(
        own,
        items.filter((i) => i.sessionId === s.id),
        payments.filter((p) => p.sessionId === s.id),
      ),
    };
  });
}

// ---------- Escritura ----------

async function lockOpen(tx: Tx, sessionId: string) {
  const [session] = await tx.select().from(tableSessions).where(eq(tableSessions.id, sessionId)).for("update");
  if (!session || session.status !== "abierta") {
    throw new TableError("La mesa ya no está abierta (¿la cerraron desde otra pantalla?). Recargá la página.");
  }
  return session;
}

async function getTurnType(tx: Tx, turnTypeId: string) {
  const [turn] = await tx.select().from(turnTypes).where(eq(turnTypes.id, turnTypeId)).limit(1);
  if (!turn) throw new TableError("Ese tipo de turno ya no existe.");
  return turn;
}

function playerValues(sessionId: string, turn: typeof turnTypes.$inferSelect, startedAt: Date) {
  return { sessionId, turnTypeId: turn.id, turnName: turn.name, minutes: turn.minutes, price: turn.price, startedAt };
}

const MAX_PLAYERS_PER_ADD = 30;

export async function startSession(input: {
  tableId: string;
  name: string;
  players: { turnTypeId: string; count: number }[];
}) {
  return db.transaction(async (tx) => {
    const [table] = await tx.select().from(playTables).where(eq(playTables.id, input.tableId)).limit(1);
    if (!table) throw new TableError("La mesa ya no existe.");
    const [open] = await tx
      .select({ id: tableSessions.id })
      .from(tableSessions)
      .where(and(eq(tableSessions.tableId, table.id), eq(tableSessions.status, "abierta")))
      .limit(1);
    if (open) throw new TableError("La mesa ya está ocupada.");

    const now = new Date();
    const [session] = await tx
      .insert(tableSessions)
      .values({ tableId: table.id, tableName: table.name, name: input.name, startedAt: now })
      .returning();
    const values = [];
    for (const { turnTypeId, count } of input.players) {
      if (count <= 0) continue;
      const turn = await getTurnType(tx, turnTypeId);
      for (let i = 0; i < Math.min(count, MAX_PLAYERS_PER_ADD); i++) values.push(playerValues(session.id, turn, now));
    }
    if (values.length > 0) await tx.insert(sessionPlayers).values(values);
    return session;
  });
}

export async function renameSession(sessionId: string, name: string) {
  await db.transaction(async (tx) => {
    await lockOpen(tx, sessionId);
    await tx.update(tableSessions).set({ name }).where(eq(tableSessions.id, sessionId));
  });
}

// Persona que se suma: su turno empieza ahora.
export async function addPlayer(sessionId: string, turnTypeId: string) {
  await db.transaction(async (tx) => {
    await lockOpen(tx, sessionId);
    const turn = await getTurnType(tx, turnTypeId);
    await tx.insert(sessionPlayers).values(playerValues(sessionId, turn, new Date()));
  });
}

// Cambiar el turno de una persona (se pasaron o cambiaron de idea): conserva su hora de
// inicio y toma el precio actual del nuevo turno.
export async function changePlayerTurn(playerId: string, turnTypeId: string) {
  await db.transaction(async (tx) => {
    const [player] = await tx.select().from(sessionPlayers).where(eq(sessionPlayers.id, playerId)).limit(1);
    if (!player) throw new TableError("Esa persona ya no está en la mesa.");
    await lockOpen(tx, player.sessionId);
    const turn = await getTurnType(tx, turnTypeId);
    await tx
      .update(sessionPlayers)
      .set({ turnTypeId: turn.id, turnName: turn.name, minutes: turn.minutes, price: turn.price })
      .where(eq(sessionPlayers.id, playerId));
  });
}

export async function removePlayer(playerId: string) {
  await db.transaction(async (tx) => {
    const [player] = await tx.select().from(sessionPlayers).where(eq(sessionPlayers.id, playerId)).limit(1);
    if (!player) return;
    await lockOpen(tx, player.sessionId);
    await tx.delete(sessionPlayers).where(eq(sessionPlayers.id, playerId));
  });
}

// Suma una unidad del consumible (si ya estaba en la cuenta, aumenta la cantidad).
export async function addItem(sessionId: string, consumableId: string) {
  await db.transaction(async (tx) => {
    await lockOpen(tx, sessionId);
    const [consumable] = await tx.select().from(consumables).where(eq(consumables.id, consumableId)).limit(1);
    if (!consumable) throw new TableError("Ese consumible ya no existe.");
    // Mismo consumible al mismo precio: se suma al renglón existente.
    const [existing] = await tx
      .select({ id: sessionItems.id })
      .from(sessionItems)
      .where(
        and(
          eq(sessionItems.sessionId, sessionId),
          eq(sessionItems.consumableId, consumable.id),
          eq(sessionItems.unitPrice, consumable.price),
        ),
      )
      .limit(1);
    if (existing) {
      await tx
        .update(sessionItems)
        .set({ quantity: sql`${sessionItems.quantity} + 1` })
        .where(eq(sessionItems.id, existing.id));
    } else {
      await tx.insert(sessionItems).values({
        sessionId,
        consumableId: consumable.id,
        name: consumable.name,
        unitPrice: consumable.price,
        unitCost: consumable.cost,
        quantity: 1,
      });
    }
  });
}

// Cantidad 0 = sacar el renglón.
export async function setItemQuantity(itemId: string, quantity: number) {
  await db.transaction(async (tx) => {
    const [item] = await tx.select().from(sessionItems).where(eq(sessionItems.id, itemId)).limit(1);
    if (!item) return;
    await lockOpen(tx, item.sessionId);
    if (quantity <= 0) await tx.delete(sessionItems).where(eq(sessionItems.id, itemId));
    else await tx.update(sessionItems).set({ quantity }).where(eq(sessionItems.id, itemId));
  });
}

// Pago a cuenta o al liberar. No puede pasarse de lo que falta pagar. Con gift card, se
// descuenta del saldo en el momento.
export async function addPayment(sessionId: string, method: CounterPaymentMethod, amount: number, giftCardCode = "") {
  await db.transaction(async (tx) => {
    await lockOpen(tx, sessionId);
    const detail = await totalsIn(tx, sessionId);
    if (amount > detail.pending) {
      throw new TableError(
        detail.pending <= 0
          ? "La mesa ya está paga."
          : `El pago es mayor a lo que falta (${formatPrice(detail.pending)}).`,
      );
    }
    const giftCardId = method === "giftcard" ? (await spendGiftCard(tx, giftCardCode, amount, { sessionId })).card.id : null;
    await tx.insert(sessionPayments).values({ sessionId, method, amount, giftCardId });
  });
}

export async function removePayment(paymentId: string) {
  await db.transaction(async (tx) => {
    const [payment] = await tx.select().from(sessionPayments).where(eq(sessionPayments.id, paymentId)).limit(1);
    if (!payment) return;
    await lockOpen(tx, payment.sessionId);
    const deleted = await tx.delete(sessionPayments).where(eq(sessionPayments.id, paymentId)).returning();
    // Si otra pantalla lo borró recién, el saldo ya volvió.
    if (deleted.length > 0 && payment.giftCardId) {
      await returnToGiftCard(tx, payment.giftCardId, payment.amount, { sessionId: payment.sessionId });
    }
  });
}

async function totalsIn(tx: Tx, sessionId: string) {
  const [players, items, payments] = await Promise.all([
    tx.select({ price: sessionPlayers.price }).from(sessionPlayers).where(eq(sessionPlayers.sessionId, sessionId)),
    tx
      .select({ unitPrice: sessionItems.unitPrice, quantity: sessionItems.quantity })
      .from(sessionItems)
      .where(eq(sessionItems.sessionId, sessionId)),
    tx.select({ amount: sessionPayments.amount }).from(sessionPayments).where(eq(sessionPayments.sessionId, sessionId)),
  ]);
  return sessionTotals(players, items, payments);
}

// Liberar la mesa: solo si lo pagado coincide con el total.
export async function closeSession(sessionId: string) {
  return db.transaction(async (tx) => {
    await lockOpen(tx, sessionId);
    const t = await totalsIn(tx, sessionId);
    if (t.pending > 0) throw new TableError("Todavía falta cobrar. Registrá los pagos antes de liberar la mesa.");
    if (t.pending < 0) throw new TableError("Lo pagado supera el total: borrá o corregí algún pago.");
    await tx
      .update(tableSessions)
      .set({ status: "cerrada", closedAt: new Date(), total: t.total })
      .where(eq(tableSessions.id, sessionId));
    return t.total;
  });
}

// Anular una mesa abierta (se abrió por error) o una ya cobrada (se cargó mal). No
// cuenta en ventas ni en estadísticas. Lo pagado con gift card vuelve a su saldo.
export async function voidSession(sessionId: string, reason: string) {
  return db.transaction(async (tx) => {
    const [session] = await tx.select().from(tableSessions).where(eq(tableSessions.id, sessionId)).for("update");
    if (!session || session.status === "anulada") return false;
    await tx
      .update(tableSessions)
      .set({ status: "anulada", voidReason: reason, closedAt: session.closedAt ?? new Date() })
      .where(eq(tableSessions.id, sessionId));
    await returnGiftCardUses(tx, { sessionId });
    return true;
  });
}
