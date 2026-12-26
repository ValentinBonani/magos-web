import { and, desc, eq, gt, gte, isNotNull, lt, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { analyticsEvents as a, events, products } from "@/db/schema";
import { addDays, argentinaToday, chartBuckets, productSales, TIME_ZONE } from "@/lib/stats";

// Consultas de la página Visitas del panel. Casi todo se cuenta en visitas (no en clics):
// si alguien mira tres veces el mismo juego en una visita, cuenta una.

const TOP_LIMIT = 10;
const visits = sql<number>`count(distinct ${a.visitId})::int`;
const visitsWhere = (condition: SQL) => sql<number>`(count(distinct ${a.visitId}) filter (where ${condition}))::int`;

function between(from: string, to: string) {
  return and(
    gte(a.createdAt, new Date(`${from}T00:00:00-03:00`)),
    lt(a.createdAt, new Date(`${addDays(to, 1)}T00:00:00-03:00`)),
  );
}

// Totales y embudo. Cada paso cuenta las visitas que lo hicieron; no hace falta haber pasado
// por el anterior (el carrito queda guardado de un día para el otro).
export async function visitTotals(from: string, to: string) {
  const [row] = await db
    .select({
      visits,
      pageViews: sql<number>`(count(*) filter (where ${a.kind} = 'pagina'))::int`,
      mobile: visitsWhere(sql`${a.mobile}`),
      product: visitsWhere(sql`${a.kind} = 'pagina' and ${a.path} like '/producto/%'`),
      cart: visitsWhere(sql`${a.kind} = 'carrito'`),
      checkout: visitsWhere(sql`${a.kind} = 'pagina' and ${a.path} = '/checkout'`),
      order: visitsWhere(sql`${a.kind} = 'pedido'`),
      request: visitsWhere(sql`${a.kind} = 'encargo'`),
      whatsapp: visitsWhere(sql`${a.kind} = 'contacto' and ${a.detail} = 'whatsapp'`),
      instagram: visitsWhere(sql`${a.kind} = 'contacto' and ${a.detail} = 'instagram'`),
      map: visitsWhere(sql`${a.kind} = 'contacto' and ${a.detail} = 'mapa'`),
      email: visitsWhere(sql`${a.kind} = 'contacto' and ${a.detail} = 'email'`),
    })
    .from(a)
    .where(between(from, to));
  return row;
}

export async function visitsChart(from: string, to: string) {
  const { unit, format, buckets } = chartBuckets(from, to);
  // Literales (constantes) para que el GROUP BY coincida con el SELECT.
  const bucket = sql<string>`to_char(${a.createdAt} at time zone '${sql.raw(TIME_ZONE)}', '${sql.raw(format)}')`;
  const rows = await db.select({ bucket, visits }).from(a).where(between(from, to)).groupBy(bucket);
  const byKey = new Map(rows.map((r) => [r.bucket, r.visits]));
  return { unit, bars: buckets.map((b) => ({ ...b, visits: byKey.get(b.key) ?? 0 })) };
}

export async function topViewedProducts(from: string, to: string) {
  const views = visitsWhere(sql`${a.kind} = 'pagina'`);
  return db
    .select({
      id: products.id,
      name: products.name,
      stock: products.stock,
      views,
      carts: visitsWhere(sql`${a.kind} = 'carrito'`),
    })
    .from(a)
    .innerJoin(products, eq(products.id, a.productId))
    .where(between(from, to))
    .groupBy(products.id)
    .having(sql`${views} > 0`)
    .orderBy(desc(views), products.name)
    .limit(TOP_LIMIT);
}

// Productos con stock que mucha gente mira y no se vendieron (ni en la web ni en el local)
// en el período: para revisar precio, fotos o descripción.
export const MIN_VIEWS_WITHOUT_SALES = 10;

export async function viewedWithoutSales(from: string, to: string) {
  const views = visitsWhere(sql`${a.kind} = 'pagina'`);
  const [viewed, sales] = await Promise.all([
    db
      .select({ id: products.id, name: products.name, price: products.price, views, carts: visitsWhere(sql`${a.kind} = 'carrito'`) })
      .from(a)
      .innerJoin(products, eq(products.id, a.productId))
      .where(and(between(from, to), eq(products.active, true), gt(products.stock, 0)))
      .groupBy(products.id)
      .having(sql`${views} >= ${MIN_VIEWS_WITHOUT_SALES}`)
      .orderBy(desc(views), products.name),
    productSales(from, to),
  ]);
  const sold = new Set(sales.map((s) => s.productId));
  return viewed.filter((p) => !sold.has(p.id)).slice(0, TOP_LIMIT);
}

// ---------- Últimos 30 días (Reposición y ficha del producto) ----------

export const RECENT_DAYS = 30;
const recentFrom = (today: string) => addDays(today, 1 - RECENT_DAYS);

// Visitas a la página de cada producto.
export async function recentViewsByProduct(today = argentinaToday()) {
  const rows = await db
    .select({ id: a.productId, visits })
    .from(a)
    .where(and(between(recentFrom(today), today), eq(a.kind, "pagina"), isNotNull(a.productId)))
    .groupBy(a.productId);
  return new Map(rows.map((r) => [r.id!, r.visits]));
}

export async function recentMissingSearches(today = argentinaToday()) {
  return topSearches(recentFrom(today), today, { missing: true });
}

export async function recentProductActivity(productId: string, today = argentinaToday()) {
  const from = recentFrom(today);
  const [[row], sales] = await Promise.all([
    db
      .select({
        views: visitsWhere(sql`${a.kind} = 'pagina'`),
        soldOutViews: visitsWhere(sql`${a.kind} = 'pagina' and ${a.soldOut}`),
        carts: visitsWhere(sql`${a.kind} = 'carrito'`),
      })
      .from(a)
      .where(and(between(from, today), eq(a.productId, productId))),
    productSales(from, today),
  ]);
  return { ...row, sold: sales.find((s) => s.productId === productId)?.units ?? 0 };
}

export async function topViewedEvents(from: string, to: string) {
  const views = visitsWhere(sql`${a.kind} = 'pagina'`);
  return db
    .select({
      id: events.id,
      title: events.title,
      startsAt: events.startsAt,
      views,
      whatsapp: visitsWhere(sql`${a.kind} = 'contacto' and ${a.detail} = 'whatsapp'`),
    })
    .from(a)
    .innerJoin(events, eq(events.id, a.eventId))
    .where(between(from, to))
    .groupBy(events.id)
    .having(sql`${views} > 0`)
    .orderBy(desc(views), events.title)
    .limit(TOP_LIMIT);
}

// Las demás páginas (productos y eventos tienen su propia lista).
export async function topPages(from: string, to: string) {
  return db
    .select({ path: a.path, visits })
    .from(a)
    .where(
      and(
        between(from, to),
        eq(a.kind, "pagina"),
        sql`${a.path} not like '/producto/%' and ${a.path} not like '/eventos/%'`,
      ),
    )
    .groupBy(a.path)
    .orderBy(desc(visits), a.path)
    .limit(TOP_LIMIT);
}

// `missing`: las que no encontraron nada la última vez que se buscaron.
export async function topSearches(from: string, to: string, { missing }: { missing: boolean }) {
  const lastResults = sql<number>`(array_agg(${a.results} order by ${a.createdAt} desc))[1]`;
  return db
    .select({ query: sql<string>`${a.query}`, visits, results: lastResults })
    .from(a)
    .where(and(between(from, to), eq(a.kind, "busqueda"), isNotNull(a.query)))
    .groupBy(a.query)
    .having(missing ? sql`${lastResults} = 0` : sql`${lastResults} > 0`)
    .orderBy(desc(visits), a.query)
    .limit(TOP_LIMIT);
}

const orderVisits = visitsWhere(sql`${a.kind} = 'pedido'`);

export async function visitSources(from: string, to: string) {
  return db
    .select({ name: a.source, visits, orders: orderVisits })
    .from(a)
    .where(between(from, to))
    .groupBy(a.source)
    .orderBy(desc(visits), a.source)
    .limit(TOP_LIMIT);
}

export async function visitCampaigns(from: string, to: string) {
  return db
    .select({ name: sql<string>`${a.campaign}`, visits, orders: orderVisits })
    .from(a)
    .where(and(between(from, to), isNotNull(a.campaign)))
    .groupBy(a.campaign)
    .orderBy(desc(visits), a.campaign)
    .limit(TOP_LIMIT);
}
