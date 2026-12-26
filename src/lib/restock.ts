import { and, eq, gte, inArray, isNotNull, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  categories,
  orderItems,
  orders,
  productRequests,
  products,
  publishers,
  SECTION_LABELS,
  type Section,
} from "@/db/schema";
import { recentMissingSearches, recentViewsByProduct } from "@/lib/analytics-stats";
import { LOW_STOCK_THRESHOLD } from "@/lib/low-stock";
import { groupKey } from "@/lib/product-requests";
import { SOLD_STATUSES } from "@/lib/stats";

// Reposición (ver requerimientos): qué volver a pedir, agrupado por proveedor.

export const RESTOCK_PERIODS = [1, 2, 3, 6] as const;
export type RestockPeriod = (typeof RESTOCK_PERIODS)[number];
export const DEFAULT_RESTOCK_PERIOD: RestockPeriod = 2;
// La cantidad sugerida cubre este tiempo de ventas.
const COVER_MONTHS = 2;

// Magic, Pokémon y Accesorios se agrupan por sección (no tienen editorial).
const SECTION_GROUPS: Section[] = ["magic", "pokemon", "accesorios"];

export type RestockProductInput = {
  id: string;
  name: string;
  stock: number;
  cost: number | null;
  publisher: string | null;
  section: Section;
};

export type RestockRequestInput = {
  productId: string | null;
  productName: string;
  // Nombre de la editorial (el actual si es de la lista, o el escrito); null = sin editorial.
  publisher: string | null;
};

export type RestockItem = RestockProductInput & {
  sold: number;
  suggested: number;
  requests: number;
  // Visitas a su página en los últimos 30 días.
  views: number;
};

export type RestockGroup = {
  key: string;
  label: string;
  items: RestockItem[];
  sold: number;
  // Costo de la cantidad sugerida (solo de los productos con costo cargado).
  suggestedCost: number;
  // Encargos de productos que no están en el catálogo: nombre y cantidad de personas.
  unmatchedRequests: { name: string; count: number }[];
};

function groupOf(p: { publisher: string | null; section: Section }) {
  if (SECTION_GROUPS.includes(p.section)) return { key: `sec:${p.section}`, label: SECTION_LABELS[p.section] };
  return publisherGroup(p.publisher);
}

function publisherGroup(publisher: string | null) {
  const name = publisher?.trim();
  return name ? { key: `ed:${groupKey(name)}`, label: name } : { key: "none", label: "Sin editorial" };
}

// Entra si tiene 1 o menos, o si al ritmo de venta del período no le alcanza para un mes.
export function needsRestock(stock: number, sold: number, months: number) {
  return stock <= LOW_STOCK_THRESHOLD || stock < sold / months;
}

// Lo necesario para cubrir COVER_MONTHS de ventas, menos lo que hay. Al menos 1 si está
// agotado y se vendió en el período. 0 = sin sugerencia (no se vendió).
export function suggestedQuantity(stock: number, sold: number, months: number) {
  const needed = Math.ceil((sold / months) * COVER_MONTHS) - stock;
  return Math.max(needed, stock === 0 && sold > 0 ? 1 : 0);
}

export function buildRestock(
  catalog: RestockProductInput[],
  soldById: Map<string, number>,
  months: number,
  requests: RestockRequestInput[],
  viewsById: Map<string, number> = new Map(),
): RestockGroup[] {
  const groups = new Map<string, RestockGroup>();
  const getGroup = (g: { key: string; label: string }) => {
    let group = groups.get(g.key);
    if (!group) {
      group = { ...g, items: [], sold: 0, suggestedCost: 0, unmatchedRequests: [] };
      groups.set(g.key, group);
    }
    return group;
  };

  const listed = new Map<string, RestockItem>();
  for (const p of catalog) {
    const sold = soldById.get(p.id) ?? 0;
    if (!needsRestock(p.stock, sold, months)) continue;
    const item: RestockItem = {
      ...p,
      sold,
      suggested: suggestedQuantity(p.stock, sold, months),
      requests: 0,
      views: viewsById.get(p.id) ?? 0,
    };
    listed.set(p.id, item);
    getGroup(groupOf(p)).items.push(item);
  }

  // Encargos: al producto si se hizo desde él o si el nombre coincide con uno del
  // catálogo; si el producto tiene stock, no va. Si no hay producto, a su editorial.
  const byName = new Map(catalog.map((p) => [groupKey(p.name), p.id]));
  const unmatched = new Map<string, Map<string, { name: string; count: number }>>();
  for (const r of requests) {
    const productId = r.productId ?? byName.get(groupKey(r.productName)) ?? null;
    if (productId) {
      const item = listed.get(productId);
      if (item) item.requests++;
      continue;
    }
    const group = getGroup(publisherGroup(r.publisher));
    let names = unmatched.get(group.key);
    if (!names) unmatched.set(group.key, (names = new Map()));
    const key = groupKey(r.productName);
    const entry = names.get(key) ?? { name: r.productName, count: 0 };
    entry.count++;
    names.set(key, entry);
  }

  for (const g of groups.values()) {
    g.items.sort(
      (a, b) =>
        b.sold - a.sold || b.requests - a.requests || b.views - a.views || a.stock - b.stock || a.name.localeCompare(b.name),
    );
    g.sold = g.items.reduce((s, i) => s + i.sold, 0);
    g.suggestedCost = g.items.reduce((s, i) => s + (i.cost ?? 0) * i.suggested, 0);
    g.unmatchedRequests = [...(unmatched.get(g.key)?.values() ?? [])].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }

  const requestCount = (g: RestockGroup) =>
    g.items.reduce((s, i) => s + i.requests, 0) + g.unmatchedRequests.reduce((s, r) => s + r.count, 0);
  return [...groups.values()].sort(
    (a, b) =>
      Number(a.key === "none") - Number(b.key === "none") ||
      b.sold - a.sold ||
      requestCount(b) - requestCount(a) ||
      a.label.localeCompare(b.label),
  );
}

// Búsquedas sin resultado que siguen sin tener un producto que coincida (si ya se cargó, no van).
function stillMissing<T extends { query: string }>(searches: T[], catalog: { name: string }[]) {
  const names = catalog.map((p) => groupKey(p.name));
  return searches.filter((s) => {
    const words = groupKey(s.query).split(" ").filter(Boolean);
    return !names.some((name) => words.every((w) => name.includes(w)));
  });
}

export async function loadRestock(months: RestockPeriod, today?: string) {
  const since = new Date();
  since.setMonth(since.getMonth() - months);

  const [catalog, sales, requests, viewsById, searches] = await Promise.all([
    db
      .select({
        id: products.id,
        name: products.name,
        stock: products.stock,
        cost: products.cost,
        publisher: products.publisher,
        section: categories.section,
      })
      .from(products)
      .innerJoin(categories, eq(categories.id, products.categoryId))
      .where(eq(products.active, true)),
    db
      .select({ productId: orderItems.productId, units: sql<number>`sum(${orderItems.quantity})::int` })
      .from(orderItems)
      .innerJoin(orders, eq(orders.id, orderItems.orderId))
      .where(
        and(
          inArray(orders.status, SOLD_STATUSES),
          gte(orders.createdAt, since),
          eq(orderItems.isConsumable, false),
          isNotNull(orderItems.productId),
        ),
      )
      .groupBy(orderItems.productId),
    db
      .select({
        productId: productRequests.productId,
        productName: productRequests.productName,
        publisher: sql<string | null>`coalesce(${publishers.name}, ${productRequests.publisherName})`,
      })
      .from(productRequests)
      .leftJoin(publishers, eq(publishers.id, productRequests.publisherId))
      .where(eq(productRequests.status, "pendiente")),
    recentViewsByProduct(today),
    recentMissingSearches(today),
  ]);

  const soldById = new Map(sales.map((s) => [s.productId!, s.units]));
  return {
    groups: buildRestock(catalog, soldById, months, requests, viewsById),
    missingSearches: stillMissing(searches, catalog),
  };
}
