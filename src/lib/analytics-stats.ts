import { and, eq, gt, gte, inArray, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { analyticsDaily, analyticsEvents as a, events, products } from "@/db/schema";
import { addDays, argentinaToday, chartBuckets, productSales, TIME_ZONE } from "@/lib/stats";

// Consultas de visitas para el panel. Se cuenta en visitas (no en clics): si alguien mira
// tres veces el mismo juego en una visita, cuenta una.
//
// Todo sale de filas (día, tipo, clave, visitas, extra), que se calculan del detalle
// (dailyRows) o, si el día ya se archivó, se leen de analytics_daily:
//   total     clave = TOTAL_KEYS                 (en "paginas", páginas vistas, no visitas)
//   producto  clave = id        extra = visitas que lo agregaron al carrito
//   evento    clave = id        extra = visitas que tocaron WhatsApp
//   pagina    clave = ruta
//   busqueda  clave = texto     extra = resultados la última vez que se buscó ese día
//   origen    clave = origen    extra = visitas con pedido
//   campania  clave = campaña   extra = visitas con pedido

const TOP_LIMIT = 10;
// El detalle se guarda estos días; después quedan los totales.
export const DETAIL_DAYS = 90;

const TOTAL_KEYS = [
  "visitas",
  "paginas",
  "celular",
  "producto",
  "carrito",
  "checkout",
  "pedido",
  "encargo",
  "whatsapp",
  "instagram",
  "mapa",
  "email",
] as const;
type TotalKey = (typeof TOTAL_KEYS)[number];

const startOf = (day: string) => new Date(`${day}T00:00:00-03:00`);

// Detalle resumido por día, entre dos días inclusive (sin `from`: desde el principio).
function dailyRows(from: string | null, to: string) {
  const until = startOf(addDays(to, 1)).toISOString();
  const since = from ? sql`and created_at >= ${startOf(from).toISOString()}::timestamptz` : sql``;
  return sql`
    with d as materialized (
      select (created_at at time zone ${TIME_ZONE})::date as day, *
      from ${a}
      where created_at < ${until}::timestamptz ${since}
    )
    select d.day, 'total' as kind, t.key, count(distinct visit_id)::int as visits, null::int as extra
    from d cross join lateral (values
      ('visitas', true),
      ('celular', mobile),
      ('producto', d.kind = 'pagina' and path like '/producto/%'),
      ('carrito', d.kind = 'carrito'),
      ('checkout', d.kind = 'pagina' and path = '/checkout'),
      ('pedido', d.kind = 'pedido'),
      ('encargo', d.kind = 'encargo'),
      ('whatsapp', d.kind = 'contacto' and detail = 'whatsapp'),
      ('instagram', d.kind = 'contacto' and detail = 'instagram'),
      ('mapa', d.kind = 'contacto' and detail = 'mapa'),
      ('email', d.kind = 'contacto' and detail = 'email')
    ) as t(key, ok)
    where t.ok group by d.day, t.key
    union all
    select day, 'total', 'paginas', count(*)::int, null from d where kind = 'pagina' group by day
    union all
    select day, 'producto', product_id::text,
      (count(distinct visit_id) filter (where kind = 'pagina'))::int,
      (count(distinct visit_id) filter (where kind = 'carrito'))::int
    from d where product_id is not null group by day, product_id
    union all
    select day, 'evento', event_id::text,
      (count(distinct visit_id) filter (where kind = 'pagina'))::int,
      (count(distinct visit_id) filter (where kind = 'contacto' and detail = 'whatsapp'))::int
    from d where event_id is not null group by day, event_id
    union all
    select day, 'pagina', path, count(distinct visit_id)::int, null
    from d where kind = 'pagina' and path not like '/producto/%' and path not like '/eventos/%' group by day, path
    union all
    select day, 'busqueda', query, count(distinct visit_id)::int, (array_agg(results order by created_at desc))[1]
    from d where kind = 'busqueda' and query is not null group by day, query
    union all
    select day, 'origen', source, count(distinct visit_id)::int, (count(distinct visit_id) filter (where kind = 'pedido'))::int
    from d group by day, source
    union all
    select day, 'campania', campaign, count(distinct visit_id)::int, (count(distinct visit_id) filter (where kind = 'pedido'))::int
    from d where campaign is not null group by day, campaign
  `;
}

// Lo archivado más lo que todavía está en el detalle.
function allRows(from: string, to: string) {
  return sql`
    select day, kind, key, visits, extra from ${analyticsDaily} where day between ${from}::date and ${to}::date
    union all
    select * from (${dailyRows(from, to)}) as detail
  `;
}

// ---------- Período ----------

type Entry = { key: string; visits: number; extra: number };
type RowKind = "total" | "producto" | "evento" | "pagina" | "busqueda" | "origen" | "campania";
export type VisitsData = Record<RowKind, Entry[]>;

// Todo lo del período en una sola consulta, ordenado de mayor a menor.
export async function loadVisits(from: string, to: string): Promise<VisitsData> {
  const rows = await db.execute<Entry & { kind: RowKind }>(sql`
    select kind, key, sum(visits)::int as visits,
      coalesce(case when kind = 'busqueda' then (array_agg(extra order by day desc))[1] else sum(extra) end, 0)::int as extra
    from (${allRows(from, to)}) as r
    group by kind, key
    order by sum(visits) desc, key
  `);
  const data: VisitsData = { total: [], producto: [], evento: [], pagina: [], busqueda: [], origen: [], campania: [] };
  for (const { kind, key, visits, extra } of rows) data[kind].push({ key, visits, extra });
  return data;
}

export function visitTotals(data: VisitsData): Record<TotalKey, number> {
  const byKey = new Map(data.total.map((t) => [t.key, t.visits]));
  return Object.fromEntries(TOTAL_KEYS.map((k) => [k, byKey.get(k) ?? 0])) as Record<TotalKey, number>;
}

export async function visitsChart(from: string, to: string) {
  const { unit, format, buckets } = chartBuckets(from, to);
  const rows = await db.execute<{ bucket: string; visits: number }>(sql`
    select to_char(day, '${sql.raw(format)}') as bucket, sum(visits)::int as visits
    from (${allRows(from, to)}) as r
    where kind = 'total' and key = 'visitas'
    group by 1
  `);
  const byKey = new Map(rows.map((r) => [r.bucket, r.visits]));
  return { unit, bars: buckets.map((b) => ({ ...b, visits: byKey.get(b.key) ?? 0 })) };
}

export const top = (entries: Entry[]) => entries.slice(0, TOP_LIMIT);

// `missing`: las que no encontraron nada la última vez que se buscaron.
export function topSearches(data: VisitsData, { missing }: { missing: boolean }) {
  return top(data.busqueda.filter((s) => (s.extra === 0) === missing));
}

export async function topViewedProducts(data: VisitsData) {
  const viewed = data.producto.filter((p) => p.visits > 0);
  // Alguno puede haberse borrado: se piden de más para completar la lista.
  const ids = viewed.slice(0, TOP_LIMIT * 3).map((p) => p.key);
  if (ids.length === 0) return [];
  const rows = await db
    .select({ id: products.id, name: products.name, stock: products.stock })
    .from(products)
    .where(inArray(products.id, ids));
  const byId = new Map(rows.map((r) => [r.id, r]));
  return viewed
    .flatMap((v) => {
      const product = byId.get(v.key);
      return product ? [{ ...product, views: v.visits, carts: v.extra }] : [];
    })
    .slice(0, TOP_LIMIT);
}

export async function topViewedEvents(data: VisitsData) {
  const viewed = data.evento.filter((e) => e.visits > 0);
  const ids = viewed.slice(0, TOP_LIMIT * 3).map((e) => e.key);
  if (ids.length === 0) return [];
  const rows = await db
    .select({ id: events.id, title: events.title, startsAt: events.startsAt })
    .from(events)
    .where(inArray(events.id, ids));
  const byId = new Map(rows.map((r) => [r.id, r]));
  return viewed
    .flatMap((v) => {
      const event = byId.get(v.key);
      return event ? [{ ...event, views: v.visits, whatsapp: v.extra }] : [];
    })
    .slice(0, TOP_LIMIT);
}

// Productos con stock que mucha gente mira y no se vendieron (ni en la web ni en el local)
// en el período: para revisar precio, fotos o descripción.
export const MIN_VIEWS_WITHOUT_SALES = 10;

export async function viewedWithoutSales(data: VisitsData, from: string, to: string) {
  const viewed = data.producto.filter((p) => p.visits >= MIN_VIEWS_WITHOUT_SALES);
  if (viewed.length === 0) return [];
  const [rows, sales] = await Promise.all([
    db
      .select({ id: products.id, name: products.name, price: products.price })
      .from(products)
      .where(and(inArray(products.id, viewed.map((v) => v.key)), eq(products.active, true), gt(products.stock, 0))),
    productSales(from, to),
  ]);
  const sold = new Set(sales.map((s) => s.productId));
  const byId = new Map(rows.map((r) => [r.id, r]));
  return viewed
    .flatMap((v) => {
      const product = byId.get(v.key);
      return product && !sold.has(product.id) ? [{ ...product, views: v.visits, carts: v.extra }] : [];
    })
    .slice(0, TOP_LIMIT);
}

// ---------- Últimos 30 días (Reposición y ficha del producto) ----------

export const RECENT_DAYS = 30;
const recentFrom = (today: string) => addDays(today, 1 - RECENT_DAYS);

export async function recentVisits(today = argentinaToday()) {
  const data = await loadVisits(recentFrom(today), today);
  return {
    viewsByProduct: new Map(data.producto.map((p) => [p.key, p.visits])),
    missingSearches: topSearches(data, { missing: true }),
  };
}

export async function recentProductActivity(productId: string, today = argentinaToday()) {
  const from = recentFrom(today);
  const count = (condition: ReturnType<typeof sql>) =>
    sql<number>`(count(distinct ${a.visitId}) filter (where ${condition}))::int`;
  const [[row], sales] = await Promise.all([
    db
      .select({
        views: count(sql`${a.kind} = 'pagina'`),
        soldOutViews: count(sql`${a.kind} = 'pagina' and ${a.soldOut}`),
        carts: count(sql`${a.kind} = 'carrito'`),
      })
      .from(a)
      .where(
        and(gte(a.createdAt, startOf(from)), lt(a.createdAt, startOf(addDays(today, 1))), eq(a.productId, productId)),
      ),
    productSales(from, today),
  ]);
  return { ...row, sold: sales.find((s) => s.productId === productId)?.units ?? 0 };
}

// ---------- Archivo ----------

// Pasa a totales diarios los días de más de DETAIL_DAYS y borra su detalle. La llama la
// tarea automática cada 5 minutos: casi siempre no hay nada para hacer. Devuelve cuántas
// filas de detalle borró.
export async function archiveOldAnalytics() {
  const lastDay = addDays(argentinaToday(), -DETAIL_DAYS - 1);
  const old = lt(a.createdAt, startOf(addDays(lastDay, 1)));
  const [pending] = await db.select({ id: a.id }).from(a).where(old).limit(1);
  if (!pending) return 0;
  return db.transaction(async (tx) => {
    // Si dos corridas se pisan, la segunda no duplica nada.
    await tx.execute(sql`
      insert into ${analyticsDaily} (day, kind, key, visits, extra) ${dailyRows(null, lastDay)}
      on conflict do nothing
    `);
    const deleted = await tx.delete(a).where(old);
    return deleted.count;
  });
}
