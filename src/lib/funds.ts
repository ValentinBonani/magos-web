import { and, asc, desc, eq, gte, inArray, lt, ne, notInArray, or, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  cashMovements,
  cashShifts,
  fundAccounts,
  fundMovements,
  orderPayments,
  orders,
  sessionPayments,
  tableSessions,
  type ExpenseCategory,
  type FundMovementKind,
  type PaymentMethod,
} from "@/db/schema";
import { formatPrice } from "@/lib/format";

// Cuentas: dónde está la plata de Magos. Saldo de una cuenta = saldo inicial + todo lo
// que pasó desde esa fecha:
// - movimientos a mano (gasto, traspaso, retiro de ganancia, ajuste);
// - caja: retiros que se llevó (+) e ingresos que puso (−) el titular, y lo que se llevó
//   al cerrar un turno (+);
// - solo la cuenta del banco: lo cobrado por transferencia, tarjeta y Mercado Pago
//   (ventas del Mostrador, pagos de mesas y pedidos web cobrados).

export class FundsError extends Error {}

export type FundAccount = typeof fundAccounts.$inferSelect;
export type FundMovement = typeof fundMovements.$inferSelect;

const TIME_ZONE = "America/Argentina/Buenos_Aires";

export const FUND_MOVEMENT_LABELS: Record<FundMovementKind, string> = {
  gasto: "Gasto",
  traspaso: "Traspaso",
  retiro_ganancia: "Retiro de ganancia",
  ajuste: "Ajuste",
};

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  proveedores: "Proveedores",
  alquiler: "Alquiler",
  servicios: "Servicios",
  sueldos: "Sueldos",
  otro: "Otro",
};

export async function listAccounts() {
  return db.select().from(fundAccounts).orderBy(asc(fundAccounts.sortOrder), asc(fundAccounts.name));
}

export async function getAccount(id: string) {
  const [account] = await db.select().from(fundAccounts).where(eq(fundAccounts.id, id)).limit(1);
  return account ?? null;
}

// Una línea del detalle de una cuenta. amount con signo: + entra, − sale.
export type LedgerEntry = {
  at: Date;
  amount: number;
  label: string;
  detail?: string;
  href?: string;
  // Movimiento a mano (se puede borrar desde Cuentas).
  movementId?: string;
  // Saldo de la cuenta después de esta línea.
  after: number;
};

// Medios que no caen en el banco: el efectivo y las gift cards (esa plata entró al venderlas).
const NOT_BANK: PaymentMethod[] = ["efectivo", "giftcard"];

// Lo cobrado por medios que no son efectivo (caen en el banco), desde `from`, por día.
async function bankCollectionsByDay(from: Date) {
  const day = (col: typeof orders.paidAt | typeof sessionPayments.createdAt) =>
    sql<string>`to_char(${col} at time zone ${TIME_ZONE}, 'YYYY-MM-DD')`;
  const [fromWeb, fromCounter, fromTables] = await Promise.all([
    // Pedidos web cobrados (un solo medio, sin la parte de gift card).
    db
      .select({
        day: day(orders.paidAt),
        method: orders.paymentMethod,
        amount: sql<number>`sum(${orders.total} - ${orders.giftCardAmount})::int`,
        last: sql<Date>`max(${orders.paidAt})`,
      })
      .from(orders)
      .where(
        and(
          eq(orders.channel, "web"),
          notInArray(orders.paymentMethod, NOT_BANK),
          gte(orders.paidAt, from),
          inArray(orders.status, ["pagado", "listo_para_retirar", "entregado"]),
        ),
      )
      .groupBy(sql`1`, orders.paymentMethod),
    // Ventas del mostrador: las partes que no se pagaron en efectivo.
    db
      .select({
        day: day(orders.paidAt),
        method: orderPayments.method,
        amount: sql<number>`sum(${orderPayments.amount})::int`,
        last: sql<Date>`max(${orders.paidAt})`,
      })
      .from(orderPayments)
      .innerJoin(orders, eq(orders.id, orderPayments.orderId))
      .where(
        and(
          eq(orders.channel, "mostrador"),
          eq(orders.status, "entregado"),
          notInArray(orderPayments.method, NOT_BANK),
          gte(orders.paidAt, from),
        ),
      )
      .groupBy(sql`1`, orderPayments.method),
    db
      .select({
        day: day(sessionPayments.createdAt),
        method: sessionPayments.method,
        amount: sql<number>`sum(${sessionPayments.amount})::int`,
        last: sql<Date>`max(${sessionPayments.createdAt})`,
      })
      .from(sessionPayments)
      .innerJoin(tableSessions, eq(tableSessions.id, sessionPayments.sessionId))
      .where(
        and(notInArray(sessionPayments.method, NOT_BANK), ne(tableSessions.status, "anulada"), gte(sessionPayments.createdAt, from)),
      )
      .groupBy(sql`1`, sessionPayments.method),
  ]);

  const byDay = new Map<string, { at: Date; total: number; byMethod: Record<string, number> }>();
  for (const r of [...fromWeb, ...fromCounter, ...fromTables]) {
    const last = new Date(r.last);
    const entry = byDay.get(r.day) ?? { at: last, total: 0, byMethod: {} };
    if (last > entry.at) entry.at = last;
    entry.total += r.amount;
    entry.byMethod[r.method] = (entry.byMethod[r.method] ?? 0) + r.amount;
    byDay.set(r.day, entry);
  }
  return [...byDay.entries()].map(([d, e]) => ({ day: d, ...e }));
}

const METHOD_LABELS: Record<string, string> = { transferencia: "transferencia", tarjeta: "tarjeta", mercadopago: "Mercado Pago" };
const dayFormatter = new Intl.DateTimeFormat("es-AR", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });

// Todo lo que movió el saldo de la cuenta desde su saldo inicial, del más viejo al más
// nuevo, y el saldo actual.
export async function accountLedger(account: FundAccount) {
  const from = account.openingAt;
  const [manual, cash, shifts, collections] = await Promise.all([
    db
      .select({ movement: fundMovements, from: fundAccounts.name })
      .from(fundMovements)
      .innerJoin(fundAccounts, eq(fundAccounts.id, fundMovements.accountId))
      .where(
        and(
          or(eq(fundMovements.accountId, account.id), eq(fundMovements.toAccountId, account.id)),
          gte(fundMovements.occurredAt, from),
        ),
      ),
    db
      .select({ movement: cashMovements, shiftStatus: cashShifts.status })
      .from(cashMovements)
      .innerJoin(cashShifts, eq(cashShifts.id, cashMovements.shiftId))
      .where(and(eq(cashMovements.accountId, account.id), gte(cashMovements.createdAt, from))),
    db
      .select()
      .from(cashShifts)
      .where(and(eq(cashShifts.takenAccountId, account.id), gte(cashShifts.closedAt, from))),
    account.kind === "banco" ? bankCollectionsByDay(from) : Promise.resolve([]),
  ]);

  const accounts = new Map((await listAccounts()).map((a) => [a.id, a.name]));
  const entries: LedgerEntry[] = [];

  for (const { movement: m, from: fromName } of manual) {
    const incoming = m.kind === "traspaso" && m.toAccountId === account.id;
    const detail =
      m.kind === "gasto"
        ? EXPENSE_CATEGORY_LABELS[m.category!]
        : m.kind === "traspaso"
          ? incoming
            ? `De ${fromName}`
            : `A ${accounts.get(m.toAccountId!) ?? "?"}`
          : undefined;
    entries.push({
      after: 0,
      at: m.occurredAt,
      amount: m.kind === "ajuste" ? m.amount : incoming ? m.amount : -m.amount,
      label: m.description || FUND_MOVEMENT_LABELS[m.kind],
      detail: m.description ? [FUND_MOVEMENT_LABELS[m.kind], detail].filter(Boolean).join(" · ") : detail,
      movementId: m.id,
    });
  }
  for (const { movement: m, shiftStatus } of cash) {
    entries.push({
      after: 0,
      at: m.createdAt,
      amount: m.kind === "retiro" ? m.amount : -m.amount,
      label: m.reason,
      detail: m.kind === "retiro" ? "Se lo llevó de la caja" : "Lo puso en la caja",
      href: shiftStatus === "abierta" ? "/admin/caja" : `/admin/caja/${m.shiftId}`,
    });
  }
  for (const s of shifts) {
    entries.push({
      after: 0,
      at: s.closedAt!,
      amount: s.takenAmount!,
      label: "Se lo llevó al cerrar la caja",
      detail: s.closingNote || undefined,
      href: `/admin/caja/${s.id}`,
    });
  }
  for (const c of collections) {
    const methods = Object.entries(c.byMethod)
      .map(([method, amount]) => `${METHOD_LABELS[method] ?? method} ${formatPrice(amount)}`)
      .join(" · ");
    entries.push({
      after: 0,
      at: c.at,
      amount: c.total,
      label: `Cobros del ${dayFormatter.format(new Date(`${c.day}T00:00:00Z`))}`,
      detail: methods,
      href: `/admin/caja/historial?dia=${c.day}`,
    });
  }

  entries.sort((a, b) => a.at.getTime() - b.at.getTime());
  let balance = account.openingBalance;
  for (const e of entries) e.after = balance += e.amount;
  return { entries, balance };
}

export async function accountsWithBalances() {
  const accounts = await listAccounts();
  const ledgers = await Promise.all(accounts.map((a) => accountLedger(a)));
  return accounts.map((account, i) => ({ account, balance: ledgers[i].balance }));
}

// Movimientos a mano de un período (para el listado de Cuentas), del más nuevo al más viejo.
export async function movementsBetween(from: Date, to: Date) {
  return db
    .select()
    .from(fundMovements)
    .where(and(gte(fundMovements.occurredAt, from), lt(fundMovements.occurredAt, to)))
    .orderBy(desc(fundMovements.occurredAt), desc(fundMovements.createdAt));
}

export type NewFundMovement = {
  kind: FundMovementKind;
  accountId: string;
  toAccountId: string | null;
  amount: number;
  category: ExpenseCategory | null;
  description: string;
  occurredAt: Date;
};

export async function addFundMovement(input: NewFundMovement, now = new Date()) {
  const { kind, accountId, toAccountId, amount, category, description, occurredAt } = input;
  if (kind === "gasto" && !category) throw new FundsError("Elegí la categoría del gasto.");
  if (kind === "traspaso") {
    if (!toAccountId) throw new FundsError("Elegí a qué cuenta va la plata.");
    if (toAccountId === accountId) throw new FundsError("Las dos cuentas del traspaso tienen que ser distintas.");
  }
  if (kind === "ajuste" ? amount === 0 : amount <= 0) throw new FundsError("El monto tiene que ser mayor a 0.");
  if (occurredAt > now) throw new FundsError("La fecha no puede ser futura.");

  const ids = kind === "traspaso" ? [accountId, toAccountId!] : [accountId];
  const accounts = await db.select().from(fundAccounts).where(inArray(fundAccounts.id, ids));
  if (accounts.length !== ids.length) throw new FundsError("Cuenta inválida. Recargá la página.");
  for (const a of accounts) {
    if (occurredAt < a.openingAt) {
      throw new FundsError(
        `La fecha es anterior al saldo inicial de ${a.name} (${a.openingAt.toLocaleDateString("es-AR", { timeZone: TIME_ZONE })}): no contaría en el saldo.`,
      );
    }
  }

  const [movement] = await db
    .insert(fundMovements)
    .values({
      kind,
      accountId,
      toAccountId: kind === "traspaso" ? toAccountId : null,
      amount,
      category: kind === "gasto" ? category : null,
      description,
      occurredAt,
    })
    .returning();
  return movement;
}

export async function deleteFundMovement(id: string) {
  await db.delete(fundMovements).where(eq(fundMovements.id, id));
}

// Fija el saldo real de la cuenta desde ahora: lo anterior deja de contar.
export async function setOpeningBalance(accountId: string, balance: number, now = new Date()) {
  const [updated] = await db
    .update(fundAccounts)
    .set({ openingBalance: balance, openingAt: now })
    .where(eq(fundAccounts.id, accountId))
    .returning();
  if (!updated) throw new FundsError("Cuenta inválida. Recargá la página.");
  return updated;
}

// Gastos de un período por categoría.
export async function expensesByCategory(from: Date, to: Date) {
  const rows = await db
    .select({ category: fundMovements.category, total: sql<number>`sum(${fundMovements.amount})::int` })
    .from(fundMovements)
    .where(and(eq(fundMovements.kind, "gasto"), gte(fundMovements.occurredAt, from), lt(fundMovements.occurredAt, to)))
    .groupBy(fundMovements.category);
  return rows.map((r) => ({ category: r.category!, total: r.total }));
}
