import { and, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  orderItems,
  orders,
  sessionItems,
  sessionPlayers,
  tableSessions,
  type Channel,
  type OrderStatus,
} from "@/db/schema";

// Estadísticas de ventas (ver requerimientos). Cuentan los pedidos web cobrados, las
// ventas del mostrador (que quedan "entregado"; las anuladas quedan "cancelado") y las
// mesas de juego cobradas (canal "mesas"; las anuladas no cuentan).
// Cada venta se ubica por la fecha del pedido (las mesas, por la hora en que se
// liberaron), en horario de Argentina (UTC-3 todo el año).
export const SOLD_STATUSES: OrderStatus[] = ["pagado", "listo_para_retirar", "entregado"];

export const TIME_ZONE = "America/Argentina/Buenos_Aires";

// ---------- Fechas ("AAAA-MM-DD", día de Argentina) ----------

export function argentinaToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(now);
}

export function isDay(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return new Date(`${value}T00:00:00Z`).toISOString().startsWith(value);
}

export function addDays(day: string, n: number) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

function monthStart(day: string) {
  return `${day.slice(0, 7)}-01`;
}

function lastDayOfMonth(day: string) {
  return addDays(monthStart(addDays(monthStart(day), 31)), -1);
}

const shortDate = new Intl.DateTimeFormat("es-AR", { timeZone: "UTC", day: "numeric", month: "short" });
const monthName = new Intl.DateTimeFormat("es-AR", { timeZone: "UTC", month: "long", year: "numeric" });
const shortMonth = new Intl.DateTimeFormat("es-AR", { timeZone: "UTC", month: "short", year: "2-digit" });

// "3 nov." / "3 nov. – 24 nov."
export function formatDayRange(from: string, to: string) {
  const f = (d: string) => shortDate.format(new Date(`${d}T00:00:00Z`));
  return from === to ? f(from) : `${f(from)} – ${f(to)}`;
}

// ---------- Períodos ----------

export const PERIODS = [
  { key: "hoy", label: "Hoy" },
  { key: "semana", label: "Esta semana" },
  { key: "mes", label: "Este mes" },
  { key: "mes-pasado", label: "Mes pasado" },
] as const;

export type PeriodKey = (typeof PERIODS)[number]["key"] | "rango";

export type Period = {
  key: PeriodKey;
  from: string;
  to: string;
  label: string;
  // Período anterior para comparar.
  prevFrom: string;
  prevTo: string;
  prevLabel: string;
};

// Rango a elección: como máximo un año.
export const MAX_RANGE_DAYS = 366;

export function resolvePeriod(params: { periodo?: unknown; desde?: unknown; hasta?: unknown }, today = argentinaToday()): Period {
  const { periodo, desde, hasta } = params;

  if (periodo === "rango" && isDay(desde) && isDay(hasta) && desde <= hasta && hasta <= today) {
    const length = daysBetween(desde, hasta);
    if (length < MAX_RANGE_DAYS) {
      const prevTo = addDays(desde, -1);
      const prevFrom = addDays(prevTo, -length);
      return {
        key: "rango",
        from: desde,
        to: hasta,
        label: formatDayRange(desde, hasta),
        prevFrom,
        prevTo,
        prevLabel: formatDayRange(prevFrom, prevTo),
      };
    }
  }

  if (periodo === "hoy") {
    const prev = addDays(today, -1);
    return { key: "hoy", from: today, to: today, label: "Hoy", prevFrom: prev, prevTo: prev, prevLabel: "ayer" };
  }

  if (periodo === "semana") {
    // De lunes a hoy; se compara con los mismos días de la semana pasada.
    const dow = new Date(`${today}T00:00:00Z`).getUTCDay();
    const monday = addDays(today, -((dow + 6) % 7));
    return {
      key: "semana",
      from: monday,
      to: today,
      label: "Esta semana",
      prevFrom: addDays(monday, -7),
      prevTo: addDays(today, -7),
      prevLabel: "la semana pasada",
    };
  }

  if (periodo === "mes-pasado") {
    const from = monthStart(addDays(monthStart(today), -1));
    const prevFrom = monthStart(addDays(from, -1));
    return {
      key: "mes-pasado",
      from,
      to: lastDayOfMonth(from),
      label: monthName.format(new Date(`${from}T00:00:00Z`)),
      prevFrom,
      prevTo: lastDayOfMonth(prevFrom),
      prevLabel: monthName.format(new Date(`${prevFrom}T00:00:00Z`)),
    };
  }

  // Este mes (por defecto): del 1 a hoy; se compara con los mismos días del mes pasado.
  const from = monthStart(today);
  const prevFrom = monthStart(addDays(from, -1));
  const prevLast = lastDayOfMonth(prevFrom);
  const sameDay = `${prevFrom.slice(0, 8)}${today.slice(8)}`;
  return {
    key: "mes",
    from,
    to: today,
    label: "Este mes",
    prevFrom,
    prevTo: sameDay < prevLast ? sameDay : prevLast,
    prevLabel: "los mismos días del mes pasado",
  };
}

// ---------- Consultas ----------

function soldBetween(from: string, to: string) {
  return and(
    inArray(orders.status, SOLD_STATUSES),
    gte(orders.createdAt, new Date(`${from}T00:00:00-03:00`)),
    lt(orders.createdAt, new Date(`${addDays(to, 1)}T00:00:00-03:00`)),
  );
}

function closedBetween(from: string, to: string) {
  return and(
    eq(tableSessions.status, "cerrada"),
    gte(tableSessions.closedAt, new Date(`${from}T00:00:00-03:00`)),
    lt(tableSessions.closedAt, new Date(`${addDays(to, 1)}T00:00:00-03:00`)),
  );
}

export type StatsChannel = Channel | "mesas";
export const STATS_CHANNELS: readonly StatsChannel[] = ["web", "mostrador", "mesas"];

// Lo pagado con gift card ya contó como venta el día que se compró: no se vuelve a sumar.
// (Nombres literales: dentro de una subconsulta Drizzle no siempre pone el de la tabla.)
const orderGift = sql`coalesce((select sum(gp.amount) from order_payments gp where gp.order_id = "orders"."id" and gp.method = 'giftcard'), 0)`;
const tableGift = sql`coalesce((select sum(gp.amount) from session_payments gp where gp.session_id = "table_sessions"."id" and gp.method = 'giftcard'), 0)`;

// Lo cobrado: con el descuento, sin el envío y sin lo pagado con gift card.
const amount = sql<number>`coalesce(sum("orders"."total" - "orders"."shipping_cost" - ${orderGift}), 0)::int`;
const tableAmount = sql<number>`coalesce(sum("table_sessions"."total" - ${tableGift}), 0)::int`;
// Una venta pagada entera con gift card tampoco cuenta en la cantidad.
const orderCount = sql<number>`(count(*) filter (where ${orderGift} = 0 or "orders"."total" > ${orderGift}))::int`;
const tableCount = sql<number>`(count(*) filter (where ${tableGift} = 0 or "table_sessions"."total" > ${tableGift}))::int`;

export type ChannelTotals = { amount: number; count: number };
export type Summary = Record<StatsChannel | "all", ChannelTotals>;

export async function salesSummary(from: string, to: string): Promise<Summary> {
  const [rows, [mesas]] = await Promise.all([
    db
      .select({ channel: orders.channel, amount, count: orderCount })
      .from(orders)
      .where(soldBetween(from, to))
      .groupBy(orders.channel),
    db
      .select({ amount: tableAmount, count: tableCount })
      .from(tableSessions)
      .where(closedBetween(from, to)),
  ]);
  const get = (c: Channel) => rows.find((r) => r.channel === c) ?? { amount: 0, count: 0 };
  const web = get("web");
  const mostrador = get("mostrador");
  return {
    web: { amount: web.amount, count: web.count },
    mostrador: { amount: mostrador.amount, count: mostrador.count },
    mesas: { amount: mesas.amount, count: mesas.count },
    all: {
      amount: web.amount + mostrador.amount + mesas.amount,
      count: web.count + mostrador.count + mesas.count,
    },
  };
}

// Lo cobrado por un renglón: los consumibles, su precio; los productos, su precio menos
// su parte del descuento del pedido (repartido según lo que pesa cada producto: con
// varios medios de pago no hay un solo %).
const itemCharged = sql`case when ${orderItems.isConsumable} then ${orderItems.unitPrice} * ${orderItems.quantity}
  else round(${orderItems.unitPrice} * ${orderItems.quantity} * (1 - ${orders.discountAmount}::numeric / nullif((
    select sum(x.unit_price * x.quantity) from order_items x where x.order_id = ${orders.id} and not x.is_consumable
  ), 0))) end`;

// Ganancia = lo cobrado por cada renglón (con el descuento del pedido) menos el precio
// de adquisición que tenía el producto al venderse. Los renglones sin costo (productos
// cargados antes de que existiera, o ventas anteriores) no se cuentan: `uncovered` es
// lo vendido en esos renglones. En las mesas, los turnos son ganancia completa y los
// consumos, precio menos costo. Vender una gift card no da ganancia: la dan los productos o
// la mesa que se pagan con ella.
export type ProfitTotals = { profit: number; uncovered: number };
export type ProfitSummary = Record<StatsChannel | "all", ProfitTotals>;

export async function profitSummary(from: string, to: string): Promise<ProfitSummary> {
  const [rows, adjustments, [turns], [consumed]] = await Promise.all([
    db
      .select({
        channel: orders.channel,
        profit: sql<number>`coalesce(sum(${itemCharged} - ${orderItems.unitCost} * ${orderItems.quantity}) filter (where ${orderItems.unitCost} is not null), 0)::int`,
        uncovered: sql<number>`coalesce(sum(${itemCharged}) filter (where ${orderItems.unitCost} is null), 0)::int`,
      })
      .from(orderItems)
      .innerJoin(orders, sql`${orders.id} = ${orderItems.orderId}`)
      .where(and(soldBetween(from, to), eq(orderItems.isGiftCard, false)))
      .groupBy(orders.channel),
    db
      .select({ channel: orders.channel, amount: sql<number>`coalesce(sum(${orders.adjustment}), 0)::int` })
      .from(orders)
      .where(soldBetween(from, to))
      .groupBy(orders.channel),
    db
      .select({ amount: sql<number>`coalesce(sum(${sessionPlayers.price}), 0)::int` })
      .from(sessionPlayers)
      .innerJoin(tableSessions, eq(tableSessions.id, sessionPlayers.sessionId))
      .where(closedBetween(from, to)),
    db
      .select({
        profit: sql<number>`coalesce(sum((${sessionItems.unitPrice} - ${sessionItems.unitCost}) * ${sessionItems.quantity}) filter (where ${sessionItems.unitCost} is not null), 0)::int`,
        uncovered: sql<number>`coalesce(sum(${sessionItems.unitPrice} * ${sessionItems.quantity}) filter (where ${sessionItems.unitCost} is null), 0)::int`,
      })
      .from(sessionItems)
      .innerJoin(tableSessions, eq(tableSessions.id, sessionItems.sessionId))
      .where(closedBetween(from, to)),
  ]);
  const get = (c: Channel) => {
    const r = rows.find((x) => x.channel === c) ?? { profit: 0, uncovered: 0 };
    // El ajuste manual del precio final (redondeo, precio a un amigo) cambia lo cobrado
    // sin cambiar el costo: va entero a la ganancia.
    const adjustment = adjustments.find((x) => x.channel === c)?.amount ?? 0;
    return { profit: r.profit + adjustment, uncovered: r.uncovered };
  };
  const web = get("web");
  const mostrador = get("mostrador");
  const mesas = { profit: turns.amount + consumed.profit, uncovered: consumed.uncovered };
  return {
    web: { profit: web.profit, uncovered: web.uncovered },
    mostrador: { profit: mostrador.profit, uncovered: mostrador.uncovered },
    mesas,
    all: {
      profit: web.profit + mostrador.profit + mesas.profit,
      uncovered: web.uncovered + mostrador.uncovered + mesas.uncovered,
    },
  };
}

// Más de 3 meses: el gráfico agrupa por mes en lugar de por día.
const MAX_DAILY_BARS = 92;

// Un lugar por día (o mes) del período, aunque no haya datos. `format` es el de to_char.
export function chartBuckets(from: string, to: string) {
  const unit: "dia" | "mes" = daysBetween(from, to) + 1 > MAX_DAILY_BARS ? "mes" : "dia";
  const buckets: { key: string; label: string }[] = [];
  for (let day = from; day <= to; day = unit === "mes" ? monthStart(addDays(lastDayOfMonth(day), 1)) : addDays(day, 1)) {
    const date = new Date(`${day}T00:00:00Z`);
    buckets.push({
      key: unit === "mes" ? day.slice(0, 7) : day,
      label: unit === "mes" ? shortMonth.format(date) : shortDate.format(date),
    });
  }
  return { unit, format: unit === "mes" ? "YYYY-MM" : "YYYY-MM-DD", buckets };
}

export type ChartBar = { key: string; label: string } & Record<StatsChannel, number>;

export async function salesChart(from: string, to: string): Promise<{ unit: "dia" | "mes"; bars: ChartBar[] }> {
  const { unit, format, buckets } = chartBuckets(from, to);
  // Literales (constantes) para que el GROUP BY coincida con el SELECT.
  const bucket = sql<string>`to_char(${orders.createdAt} at time zone '${sql.raw(TIME_ZONE)}', '${sql.raw(format)}')`;
  const tableBucket = sql<string>`to_char(${tableSessions.closedAt} at time zone '${sql.raw(TIME_ZONE)}', '${sql.raw(format)}')`;
  const [rows, tableRows] = await Promise.all([
    db
      .select({ bucket, channel: orders.channel, amount })
      .from(orders)
      .where(soldBetween(from, to))
      .groupBy(bucket, orders.channel),
    db
      .select({ bucket: tableBucket, amount: tableAmount })
      .from(tableSessions)
      .where(closedBetween(from, to))
      .groupBy(tableBucket),
  ]);

  const bars: ChartBar[] = buckets.map((b) => ({ ...b, web: 0, mostrador: 0, mesas: 0 }));
  for (const r of rows) {
    const bar = bars.find((b) => b.key === r.bucket);
    if (bar) bar[r.channel] += r.amount;
  }
  for (const r of tableRows) {
    const bar = bars.find((b) => b.key === r.bucket);
    if (bar) bar.mesas += r.amount;
  }
  return { unit, bars };
}

export type TopProduct = { productId: string | null; name: string; units: number; amount: number };

// Por producto (o por nombre, si el producto se borró). Sin consumibles. La plata de cada renglón lleva
// el descuento del pedido (redondeado), así que la suma puede diferir unos pesos del total.
export async function productSales(from: string, to: string): Promise<TopProduct[]> {
  const key = sql`coalesce(${orderItems.productId}::text, 'nombre:' || ${orderItems.name})`;
  return db
    .select({
      productId: sql<string | null>`(array_agg(${orderItems.productId}))[1]`,
      // El nombre más reciente con el que se vendió.
      name: sql<string>`(array_agg(${orderItems.name} order by ${orders.createdAt} desc))[1]`,
      units: sql<number>`sum(${orderItems.quantity})::int`,
      amount: sql<number>`sum(${itemCharged})::int`,
    })
    .from(orderItems)
    .innerJoin(orders, sql`${orders.id} = ${orderItems.orderId}`)
    .where(and(soldBetween(from, to), eq(orderItems.isConsumable, false)))
    .groupBy(key);
}
