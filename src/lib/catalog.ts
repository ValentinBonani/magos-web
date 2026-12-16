import { and, asc, count, desc, eq, gte, isNotNull, lte, notInArray, sql, type SQL } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/db";
import { categories, featuredProducts, MAX_FEATURED, productImages, products, type Section } from "@/db/schema";
import { DURATION_FILTERS, type DurationFilter } from "@/lib/duration";

// Consultas de la tienda pública. Solo muestran productos visibles (active).

export const PAGE_SIZE = 24;

// Con stock primero, después agotados; dentro de cada grupo, lo último cargado primero.
const storeOrder = [desc(sql`${products.stock} > 0`), desc(products.createdAt)];

// Búsqueda por nombre sin distinguir mayúsculas ni acentos.
function nameMatches(q: string) {
  const pattern = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
  return sql`extensions.unaccent(${products.name}) ilike extensions.unaccent(${pattern})`;
}

const cardFields = {
  id: products.id,
  slug: products.slug,
  name: products.name,
  price: products.price,
  stock: products.stock,
  image: productImages.path,
};

export type ProductCardData = {
  id: string;
  slug: string;
  name: string;
  price: number;
  stock: number;
  image: string | null;
};

function cardQuery() {
  return db
    .select(cardFields)
    .from(products)
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .leftJoin(
      productImages,
      and(eq(productImages.productId, products.id), eq(productImages.position, 0)),
    );
}

export type ProductFilters = {
  section?: Section;
  category?: string; // slug
  publisher?: string;
  players?: number; // "¿para cuántos jugadores?"
  age?: number; // "para X años o más"
  duration?: DurationFilter;
  q?: string;
  page?: number;
};

// Filtro de duración: se compara con lo que puede llegar a durar (la máxima, o la mínima si no hay máxima).
// Los productos sin duración no aparecen al filtrar.
function durationCondition(filter: DurationFilter) {
  const length = sql`coalesce(${products.maxDuration}, ${products.minDuration})`;
  const f: { max?: number; over?: number } = DURATION_FILTERS[filter];
  return f.max !== undefined ? sql`${length} <= ${f.max}` : sql`${length} > ${f.over}`;
}

export async function listProducts(filters: ProductFilters) {
  const conditions: (SQL | undefined)[] = [
    eq(products.active, true),
    filters.section ? eq(categories.section, filters.section) : undefined,
    filters.category ? eq(categories.slug, filters.category) : undefined,
    filters.publisher ? eq(products.publisher, filters.publisher) : undefined,
    // Juegos donde entra esa cantidad de jugadores (los que no tienen el dato no aparecen).
    filters.players ? lte(products.minPlayers, filters.players) : undefined,
    filters.players ? gte(products.maxPlayers, filters.players) : undefined,
    filters.age ? lte(products.minAge, filters.age) : undefined,
    filters.duration ? durationCondition(filters.duration) : undefined,
    filters.q ? nameMatches(filters.q) : undefined,
  ];
  const where = and(...conditions);
  const page = Math.max(1, filters.page ?? 1);

  const [items, [{ total }]] = await Promise.all([
    cardQuery()
      .where(where)
      .orderBy(...storeOrder)
      .limit(PAGE_SIZE)
      .offset((page - 1) * PAGE_SIZE),
    db
      .select({ total: count() })
      .from(products)
      .innerJoin(categories, eq(categories.id, products.categoryId))
      .where(where),
  ]);

  return { items, total, page, pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

// "Ingresos destacados" de la home: los elegidos en el panel, en su orden (solo los
// visibles). Si hay menos de MAX_FEATURED, se completa con los últimos cargados.
export async function featuredProductsForHome() {
  const chosen = await cardQuery()
    .innerJoin(featuredProducts, eq(featuredProducts.productId, products.id))
    .where(eq(products.active, true))
    .orderBy(asc(featuredProducts.position));
  if (chosen.length >= MAX_FEATURED) return chosen.slice(0, MAX_FEATURED);

  const ids = chosen.map((p) => p.id);
  const rest = await cardQuery()
    .where(and(eq(products.active, true), ids.length ? notInArray(products.id, ids) : undefined))
    .orderBy(...storeOrder)
    .limit(MAX_FEATURED - chosen.length);
  return [...chosen, ...rest];
}

// Sugerencias del buscador (cabecera).
export async function searchSuggestions(q: string, limit = 6) {
  return cardQuery()
    .where(and(eq(products.active, true), nameMatches(q)))
    .orderBy(...storeOrder)
    .limit(limit);
}

// Opciones de los filtros de una sección.
export async function sectionFilterOptions(section: Section) {
  const [categoryRows, publisherRows] = await Promise.all([
    db
      .select({ slug: categories.slug, name: categories.name })
      .from(categories)
      .where(eq(categories.section, section))
      .orderBy(asc(categories.name)),
    db
      .selectDistinct({ publisher: products.publisher })
      .from(products)
      .innerJoin(categories, eq(categories.id, products.categoryId))
      .where(
        and(
          eq(categories.section, section),
          eq(products.active, true),
          isNotNull(products.publisher),
        ),
      )
      .orderBy(asc(products.publisher)),
  ]);

  return {
    categories: categoryRows,
    publishers: publisherRows.map((r) => r.publisher!),
  };
}

// cache(): la ficha y su metadata comparten la misma consulta por request.
export const getProductBySlug = cache(async (slug: string) => {
  const [product] = await db
    .select({
      id: products.id,
      slug: products.slug,
      name: products.name,
      description: products.description,
      price: products.price,
      stock: products.stock,
      minPlayers: products.minPlayers,
      maxPlayers: products.maxPlayers,
      minAge: products.minAge,
      minDuration: products.minDuration,
      maxDuration: products.maxDuration,
      publisher: products.publisher,
      section: categories.section,
      categoryName: categories.name,
      categorySlug: categories.slug,
    })
    .from(products)
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .where(and(eq(products.slug, slug), eq(products.active, true)))
    .limit(1);
  if (!product) return null;

  const images = await db
    .select({ path: productImages.path })
    .from(productImages)
    .where(eq(productImages.productId, product.id))
    .orderBy(asc(productImages.position));

  return { ...product, images: images.map((i) => i.path) };
});
