import { randomBytes, randomInt } from "node:crypto";
import { and, asc, desc, eq, gt, inArray, isNotNull, isNull, lt, sql, type SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { db } from "@/db";
import { giftCardAttempts, giftCardMovements, giftCards, orders, tableSessions, type GiftCard } from "@/db/schema";
import { formatPrice } from "@/lib/format";
import { normalizeGiftCardCode } from "@/lib/gift-card-code";

// Gift cards. El saldo es la suma de los movimientos. Todo lo que lo cambia recibe la
// transacción de quien llama (el pedido o la mesa que la usa) y bloquea la fila de la gift
// card, así dos usos simultáneos no pueden gastar el mismo saldo.

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export class GiftCardError extends Error {}

// Sin I, L, O ni U: no se confunden al dictarlo o copiarlo a mano. 12 caracteres = 60 bits.
const CODE_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const CODE_LENGTH = 12;

function newCode() {
  return Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
}

// ---------- Escritura ----------

export type NewGiftCard = {
  amount: number;
  orderId?: string | null;
  buyerName?: string;
  buyerEmail?: string;
  recipientName?: string;
  recipientEmail?: string;
  message?: string;
  sendAt?: Date | null;
};

// Queda esperando el pago: sin código ni saldo hasta activateGiftCard.
export async function createGiftCard(tx: Tx, input: NewGiftCard) {
  if (!Number.isInteger(input.amount) || input.amount <= 0) throw new GiftCardError("El monto de la gift card no es válido.");
  const [card] = await tx
    .insert(giftCards)
    .values({ ...input, token: randomBytes(24).toString("base64url") })
    .returning();
  return card;
}

async function lockCard(tx: Tx, where: SQL) {
  const [card] = await tx.select().from(giftCards).where(where).for("update");
  return card ?? null;
}

async function balanceIn(tx: Tx, giftCardId: string) {
  const [row] = await tx
    .select({ balance: sql<number>`coalesce(sum(${giftCardMovements.amount}), 0)::int` })
    .from(giftCardMovements)
    .where(eq(giftCardMovements.giftCardId, giftCardId));
  return row.balance;
}

// Se acreditó el pago: genera el código y carga el saldo. Repetirla no cambia nada (Mercado
// Pago puede avisar dos veces).
export async function activateGiftCard(tx: Tx, id: string) {
  const card = await lockCard(tx, eq(giftCards.id, id));
  if (!card) throw new GiftCardError("La gift card no existe.");
  if (card.voidedAt) throw new GiftCardError("La gift card está anulada.");
  if (card.activatedAt) return card;
  const [active] = await tx
    .update(giftCards)
    .set({ code: newCode(), activatedAt: new Date() })
    .where(eq(giftCards.id, id))
    .returning();
  await tx.insert(giftCardMovements).values({ giftCardId: id, kind: "carga", amount: card.amount, orderId: card.orderId });
  return active;
}

// Dónde se usa: un pedido (o venta del mostrador) o una mesa.
export type GiftCardUse = { orderId: string } | { sessionId: string };

export async function spendGiftCard(tx: Tx, code: string, amount: number, use: GiftCardUse) {
  if (!Number.isInteger(amount) || amount <= 0) throw new GiftCardError("El monto a usar no es válido.");
  const normalized = normalizeGiftCardCode(code);
  const card = normalized ? await lockCard(tx, eq(giftCards.code, normalized)) : null;
  if (!card) throw new GiftCardError("No encontramos una gift card con ese código.");
  if (card.voidedAt) throw new GiftCardError("Esa gift card está anulada.");
  const balance = await balanceIn(tx, card.id);
  if (amount > balance) {
    throw new GiftCardError(balance === 0 ? "La gift card ya no tiene saldo." : `A la gift card le quedan ${formatPrice(balance)}.`);
  }
  await tx.insert(giftCardMovements).values({ giftCardId: card.id, kind: "uso", amount: -amount, ...use });
  return { card, balance: balance - amount };
}

// Pago de Mercado Pago que llegó después de cancelarse el pedido: el saldo había vuelto a la
// gift card y se toma de nuevo. GiftCardError si mientras tanto se gastó.
export async function spendOrderGiftCardAgain(tx: Tx, orderId: string, amount: number) {
  const [used] = await tx
    .select({ code: giftCards.code })
    .from(giftCardMovements)
    .innerJoin(giftCards, eq(giftCards.id, giftCardMovements.giftCardId))
    .where(and(eq(giftCardMovements.orderId, orderId), eq(giftCardMovements.kind, "uso")))
    .limit(1);
  await spendGiftCard(tx, used?.code ?? "", amount, { orderId });
}

// Lo que se devuelve tiene que poder usarse: si la habían dado de baja, vuelve a valer (solo
// por lo devuelto).
async function giveBack(tx: Tx, giftCardId: string, amount: number, use: GiftCardUse) {
  await tx.insert(giftCardMovements).values({ giftCardId, kind: "devolucion", amount, ...use });
  await tx
    .update(giftCards)
    .set({ voidedAt: null, voidReason: null })
    .where(and(eq(giftCards.id, giftCardId), isNotNull(giftCards.voidedAt)));
}

// Devuelve una parte puntual: se borró un pago de una mesa abierta.
export async function returnToGiftCard(tx: Tx, giftCardId: string, amount: number, use: GiftCardUse) {
  await lockCard(tx, eq(giftCards.id, giftCardId));
  await giveBack(tx, giftCardId, amount, use);
}

// Se canceló el pedido o se anuló la mesa: vuelve a cada gift card lo que se había usado ahí
// y todavía no volvió. Repetirla no devuelve dos veces.
export async function returnGiftCardUses(tx: Tx, use: GiftCardUse) {
  const where =
    "orderId" in use ? eq(giftCardMovements.orderId, use.orderId) : eq(giftCardMovements.sessionId, use.sessionId);
  // La carga también apunta al pedido (el de la compra): no es un uso.
  const onlyUses = and(where, sql`${giftCardMovements.kind} in ('uso', 'devolucion')`);
  const cards = await tx
    .selectDistinct({ id: giftCardMovements.giftCardId })
    .from(giftCardMovements)
    .where(onlyUses)
    .orderBy(asc(giftCardMovements.giftCardId));
  for (const { id } of cards) {
    // Primero el bloqueo y después la suma: otra devolución simultánea ya se ve.
    await lockCard(tx, eq(giftCards.id, id));
    const [{ net }] = await tx
      .select({ net: sql<number>`coalesce(sum(${giftCardMovements.amount}), 0)::int` })
      .from(giftCardMovements)
      .where(and(onlyUses, eq(giftCardMovements.giftCardId, id)));
    if (net < 0) await giveBack(tx, id, -net, use);
  }
}

// Anular (se devolvió la plata o se cargó mal): solo si no hay nada usado.
export async function voidGiftCard(tx: Tx, id: string, reason: string) {
  const card = await lockCard(tx, eq(giftCards.id, id));
  if (!card) throw new GiftCardError("La gift card no existe.");
  if (card.voidedAt) throw new GiftCardError("La gift card ya está anulada.");
  if (card.activatedAt) {
    const balance = await balanceIn(tx, id);
    if (balance !== card.amount) throw new GiftCardError("No se puede anular: ya se usó una parte del saldo.");
    await tx.insert(giftCardMovements).values({ giftCardId: id, kind: "anulacion", amount: -balance });
  }
  const [voided] = await tx
    .update(giftCards)
    .set({ voidedAt: new Date(), voidReason: reason })
    .where(eq(giftCards.id, id))
    .returning();
  return voided;
}

// Dar de baja: se descarta lo que quedó de una gift card ya usada en parte (un resto que nadie
// va a gastar). La venta no cambia. expectedBalance: el saldo que se vio al confirmar.
export async function retireGiftCard(tx: Tx, id: string, expectedBalance: number, reason: string) {
  const card = await lockCard(tx, eq(giftCards.id, id));
  if (!card) throw new GiftCardError("La gift card no existe.");
  if (card.voidedAt) throw new GiftCardError("La gift card ya está anulada.");
  const balance = await balanceIn(tx, id);
  if (balance !== expectedBalance) throw new GiftCardError("El saldo cambió. Recargá la página y revisalo.");
  if (balance <= 0) throw new GiftCardError("La gift card no tiene saldo.");
  if (balance === card.amount) throw new GiftCardError("Todavía no se usó: en lugar de darla de baja, anulala.");
  await tx.insert(giftCardMovements).values({ giftCardId: id, kind: "anulacion", amount: -balance });
  await tx.update(giftCards).set({ voidedAt: new Date(), voidReason: reason }).where(eq(giftCards.id, id));
}

// Se anula la venta con que se compraron: se anulan todas, o ninguna si alguna ya se usó.
export async function voidOrderGiftCards(tx: Tx, orderId: string, reason: string) {
  const cards = await tx
    .select({ id: giftCards.id, activatedAt: giftCards.activatedAt, voidedAt: giftCards.voidedAt })
    .from(giftCards)
    .where(eq(giftCards.orderId, orderId))
    .orderBy(asc(giftCards.id));
  for (const { id, activatedAt, voidedAt } of cards) {
    // Activada y anulada con la venta en pie: se dio de baja después de usarse.
    if (voidedAt && activatedAt) throw new GiftCardError("No se puede anular: la gift card ya se usó y se dio de baja.");
    if (!voidedAt) await voidGiftCard(tx, id, reason);
  }
}

// Se acreditó el pago de la compra: activa sus gift cards. Si el pedido había vencido y el
// pago llegó tarde, estaban anuladas sin haberse activado nunca: vuelven a valer.
export async function activateOrderGiftCards(tx: Tx, orderId: string) {
  await tx
    .update(giftCards)
    .set({ voidedAt: null, voidReason: null })
    .where(and(eq(giftCards.orderId, orderId), isNull(giftCards.activatedAt)));
  const cards = await tx.select({ id: giftCards.id }).from(giftCards).where(eq(giftCards.orderId, orderId)).orderBy(asc(giftCards.id));
  for (const { id } of cards) await activateGiftCard(tx, id);
}

// ---------- Lectura ----------

export type GiftCardStatus = "pendiente" | "activa" | "agotada" | "anulada";

export function giftCardStatus(card: Pick<GiftCard, "activatedAt" | "voidedAt">, balance: number): GiftCardStatus {
  if (card.voidedAt) return "anulada";
  if (!card.activatedAt) return "pendiente";
  return balance > 0 ? "activa" : "agotada";
}

export const GIFT_CARDS_PER_PAGE = 50;

const balance = sql<number>`coalesce((select sum(m.amount) from gift_card_movements m where m.gift_card_id = "gift_cards"."id"), 0)::int`;

const STATUS_WHERE: Record<GiftCardStatus, SQL | undefined> = {
  pendiente: and(isNull(giftCards.activatedAt), isNull(giftCards.voidedAt)),
  activa: and(isNull(giftCards.voidedAt), gt(balance, 0)),
  agotada: and(isNotNull(giftCards.activatedAt), isNull(giftCards.voidedAt), eq(balance, 0)),
  anulada: isNotNull(giftCards.voidedAt),
};

export async function listGiftCards({ q, status, page }: { q: string; status: GiftCardStatus | null; page: number }) {
  // strpos y no LIKE: lo escrito se busca tal cual, sin comodines.
  const contains = (column: AnyPgColumn) => sql`strpos(lower(${column}), ${q.toLowerCase()}) > 0`;
  const code = normalizeGiftCardCode(q);
  const search = q
    ? sql`(${sql.join(
        [
          ...[giftCards.buyerName, giftCards.buyerEmail, giftCards.recipientName, giftCards.recipientEmail].map(contains),
          ...(code ? [sql`strpos(${giftCards.code}, ${code}) > 0`] : []),
        ],
        sql` or `,
      )})`
    : undefined;
  const where = and(search, status ? STATUS_WHERE[status] : undefined);
  const [rows, [{ total }]] = await Promise.all([
    db
      .select({ card: giftCards, balance })
      .from(giftCards)
      .where(where)
      .orderBy(desc(giftCards.createdAt), desc(giftCards.id))
      .limit(GIFT_CARDS_PER_PAGE)
      .offset((page - 1) * GIFT_CARDS_PER_PAGE),
    db.select({ total: sql<number>`count(*)::int` }).from(giftCards).where(where),
  ]);
  return { rows, total };
}

// Plata ya cobrada en gift cards que todavía no se usó.
export async function outstandingBalance() {
  const [row] = await db.select({ total: sql<number>`coalesce(sum(${giftCardMovements.amount}), 0)::int` }).from(giftCardMovements);
  return row.total;
}

// Para el link del regalo.
export async function findGiftCardByToken(token: string) {
  const [row] = await db.select({ card: giftCards, balance }).from(giftCards).where(eq(giftCards.token, token)).limit(1);
  return row ?? null;
}

// Para cobrar: la gift card y su saldo, por código.
export async function findGiftCardByCode(code: string) {
  const normalized = normalizeGiftCardCode(code);
  if (!normalized) return null;
  const [row] = await db.select({ card: giftCards, balance }).from(giftCards).where(eq(giftCards.code, normalized)).limit(1);
  return row ?? null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

// Las que hay que mandarle al agasajado: llegó su fecha (o se activaron sin fecha y el envío
// falló). Se reintenta durante un día.
export async function giftCardsToDeliver(now = new Date()) {
  const due = sql`greatest(${giftCards.activatedAt}, ${giftCards.sendAt})`;
  const rows = await db
    .select({ id: giftCards.id })
    .from(giftCards)
    .where(
      and(
        isNotNull(giftCards.activatedAt),
        isNull(giftCards.voidedAt),
        isNull(giftCards.sentAt),
        sql`${giftCards.recipientEmail} <> ''`,
        sql`${due} <= ${now.toISOString()}::timestamptz`,
        sql`${due} > ${new Date(now.getTime() - DAY_MS).toISOString()}::timestamptz`,
      ),
    )
    .orderBy(asc(giftCards.createdAt))
    .limit(50);
  if (rows.length === 0) return [];
  return db.select({ card: giftCards, balance }).from(giftCards).where(inArray(giftCards.id, rows.map((r) => r.id)));
}

// En la web: el saldo de una gift card para pagar, con límite de códigos equivocados por
// conexión.
const MAX_FAILED_ATTEMPTS = 10;
const ATTEMPTS_WINDOW_MS = 60 * 60 * 1000;

export async function usableGiftCard(code: string, ip: string | null) {
  if (ip) {
    const [{ failed }] = await db
      .select({ failed: sql<number>`count(*)::int` })
      .from(giftCardAttempts)
      .where(and(eq(giftCardAttempts.ip, ip), gt(giftCardAttempts.createdAt, new Date(Date.now() - ATTEMPTS_WINDOW_MS))));
    if (failed >= MAX_FAILED_ATTEMPTS) {
      throw new GiftCardError("Probaste muchos códigos que no existen. Esperá una hora o escribinos por WhatsApp.");
    }
  }
  const found = await findGiftCardByCode(code);
  if (!found) {
    if (ip) await db.insert(giftCardAttempts).values({ ip });
    throw new GiftCardError("No encontramos una gift card con ese código. Revisá que esté bien escrito.");
  }
  if (found.card.voidedAt) throw new GiftCardError("Esa gift card está anulada.");
  if (found.balance <= 0) {
    throw new GiftCardError(
      "La gift card no tiene saldo. Si la usaste en un pedido que quedó sin pagar, el saldo vuelve cuando se cancela o vence.",
    );
  }
  return found;
}

export async function deleteOldGiftCardAttempts() {
  await db.delete(giftCardAttempts).where(lt(giftCardAttempts.createdAt, new Date(Date.now() - DAY_MS)));
}

// Gift cards de una venta: las que se compraron y las que se usaron para pagarla.
export async function giftCardsOfOrder(orderId: string) {
  const [sold, used] = await Promise.all([
    db.select().from(giftCards).where(eq(giftCards.orderId, orderId)).orderBy(asc(giftCards.createdAt), asc(giftCards.id)),
    db
      .selectDistinct({ id: giftCards.id, code: giftCards.code })
      .from(giftCardMovements)
      .innerJoin(giftCards, eq(giftCards.id, giftCardMovements.giftCardId))
      .where(and(eq(giftCardMovements.orderId, orderId), eq(giftCardMovements.kind, "uso"))),
  ]);
  return { sold, used };
}

export async function getGiftCardDetail(id: string) {
  const [row] = await db
    .select({ card: giftCards, balance, orderNumber: orders.number })
    .from(giftCards)
    .leftJoin(orders, eq(orders.id, giftCards.orderId))
    .where(eq(giftCards.id, id))
    .limit(1);
  if (!row) return null;
  const movements = await db
    .select({ movement: giftCardMovements, orderNumber: orders.number, tableName: tableSessions.tableName })
    .from(giftCardMovements)
    .leftJoin(orders, eq(orders.id, giftCardMovements.orderId))
    .leftJoin(tableSessions, eq(tableSessions.id, giftCardMovements.sessionId))
    .where(eq(giftCardMovements.giftCardId, id))
    .orderBy(asc(giftCardMovements.createdAt), asc(giftCardMovements.id));
  return { ...row, movements };
}
