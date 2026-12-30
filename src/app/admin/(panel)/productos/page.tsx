import { and, asc, desc, eq, isNotNull, sql } from "drizzle-orm";
import Image from "next/image";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { db } from "@/db";
import {
  categories,
  productImages,
  products,
  SECTION_LABELS,
  SECTIONS,
  type Section,
} from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { formatPrice } from "@/lib/format";
import { countLowStock, LOW_STOCK_THRESHOLD, lowStockCondition } from "@/lib/low-stock";
import { productImageUrl } from "@/lib/storage";
import { AutoSubmitSelect } from "./auto-submit-select";
import { StockCell } from "./stock-cell";
import { StockSaveBar } from "./stock-save-bar";

const ORDERS = {
  nombre: "Nombre (A → Z)",
  "nombre-desc": "Nombre (Z → A)",
  recientes: "Más recientes primero",
  stock: "Stock (menor → mayor)",
  "stock-desc": "Stock (mayor → menor)",
  estado: "Visibles primero",
  "estado-desc": "Ocultos primero",
} as const;
type Order = keyof typeof ORDERS;
const DEFAULT_ORDER: Order = "nombre";

// Orden alfabético sin distinguir mayúsculas ni acentos, ignorando signos del principio
// ("¿Quién fue?" va con la Q).
const nameKey = sql`regexp_replace(extensions.unaccent(lower(${products.name})), '^[^[:alnum:]]+', '')`;
const ORDER_BY = {
  nombre: [asc(nameKey)],
  "nombre-desc": [desc(nameKey)],
  recientes: [desc(products.createdAt)],
  stock: [asc(products.stock), asc(nameKey)],
  "stock-desc": [desc(products.stock), asc(nameKey)],
  estado: [desc(products.active), asc(nameKey)],
  "estado-desc": [asc(products.active), asc(nameKey)],
} satisfies Record<Order, unknown[]>;

const selectClass =
  "h-8 rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

export default async function ProductsPage({ searchParams }: PageProps<"/admin/productos">) {
  await requireAdmin();
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim() : "";
  const section = SECTIONS.includes(params.seccion as Section)
    ? (params.seccion as Section)
    : undefined;
  const lowStock = params.stock === "bajo";
  const publisher = typeof params.editorial === "string" && params.editorial ? params.editorial : undefined;
  const order: Order =
    typeof params.orden === "string" && Object.hasOwn(ORDERS, params.orden)
      ? (params.orden as Order)
      : DEFAULT_ORDER;

  const [rows, lowStockCount, publisherRows] = await Promise.all([
    db
    .select({
      id: products.id,
      name: products.name,
      price: products.price,
      stock: products.stock,
      active: products.active,
      section: categories.section,
      category: categories.name,
      image: productImages.path,
    })
    .from(products)
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .leftJoin(
      productImages,
      and(eq(productImages.productId, products.id), eq(productImages.position, 0)),
    )
    .where(
      and(
        q
          ? sql`extensions.unaccent(${products.name}) ilike extensions.unaccent(${`%${q.replace(/[%_\\]/g, "\\$&")}%`})`
          : undefined,
        section ? eq(categories.section, section) : undefined,
        lowStock ? lowStockCondition : undefined,
        publisher ? eq(products.publisher, publisher) : undefined,
      ),
    )
    .orderBy(...ORDER_BY[order]),
    countLowStock(),
    // Editoriales que tienen productos (incluye las que ya no están en la lista).
    db
      .selectDistinct({ name: products.publisher })
      .from(products)
      .where(isNotNull(products.publisher))
      .orderBy(asc(products.publisher)),
  ]);
  const publisherNames = publisherRows.map((r) => r.name!);

  const filterHref = (s: Section | null = section ?? null, low = lowStock, o: Order = order) => {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (s) sp.set("seccion", s);
    if (low) sp.set("stock", "bajo");
    if (publisher) sp.set("editorial", publisher);
    if (o !== DEFAULT_ORDER) sp.set("orden", o);
    const qs = sp.toString();
    return `/admin/productos${qs ? `?${qs}` : ""}`;
  };

  // Título de columna ordenable: un toque ordena por esa columna; otro, al revés.
  const sortHeader = (key: "stock" | "estado", label: string) => {
    const descKey = `${key}-desc` as const;
    return (
      <Link
        href={filterHref(undefined, undefined, order === key ? descKey : key)}
        className="inline-flex items-center gap-1 hover:text-foreground hover:underline"
        title={`Ordenar por ${label.toLowerCase()}`}
      >
        {label}
        <span aria-hidden className="text-xs">
          {order === key ? "▲" : order === descKey ? "▼" : "↕"}
        </span>
      </Link>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Productos</h1>
        <div className="flex flex-wrap gap-2">
          <a href="/admin/productos-excel" download className={buttonVariants({ variant: "outline" })}>
            Exportar a Excel
          </a>
          <Link href="/admin/productos/importar" className={buttonVariants({ variant: "outline" })}>
            Importar
          </Link>
          <Link href="/admin/productos/nuevo" className={buttonVariants()}>
            + Nuevo producto
          </Link>
        </div>
      </div>

      {params.guardado && (
        <p className="rounded-lg bg-primary/10 px-3 py-2 text-sm">Producto guardado.</p>
      )}
      {params.borrado && (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm">Producto borrado.</p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <form className="flex flex-wrap gap-2">
          {section && <input type="hidden" name="seccion" value={section} />}
          {lowStock && <input type="hidden" name="stock" value="bajo" />}
          <Input name="q" defaultValue={q} placeholder="Buscar por nombre…" className="w-56" />
          <button type="submit" className={buttonVariants({ variant: "outline" })}>
            Buscar
          </button>
          <AutoSubmitSelect
            name="editorial"
            defaultValue={publisher ?? ""}
            aria-label="Editorial"
            className={selectClass}
          >
            <option value="">Todas las editoriales</option>
            {publisherNames.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </AutoSubmitSelect>
          <AutoSubmitSelect name="orden" defaultValue={order} aria-label="Orden" className={selectClass}>
            {Object.entries(ORDERS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </AutoSubmitSelect>
        </form>
        <div className="flex flex-wrap gap-1">
          <Link
            href={filterHref(null)}
            className={buttonVariants({ variant: section ? "ghost" : "secondary", size: "sm" })}
          >
            Todas
          </Link>
          {SECTIONS.map((s) => (
            <Link
              key={s}
              href={filterHref(s)}
              className={buttonVariants({ variant: section === s ? "secondary" : "ghost", size: "sm" })}
            >
              {SECTION_LABELS[s]}
            </Link>
          ))}
          <Link
            href={filterHref(undefined, !lowStock)}
            className={buttonVariants({ variant: lowStock ? "secondary" : "ghost", size: "sm" })}
          >
            Stock bajo
            {lowStockCount > 0 && (
              <span className="ml-1 rounded-full bg-amber-500 px-1.5 text-xs text-white">{lowStockCount}</span>
            )}
          </Link>
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="py-12 text-center text-muted-foreground">
          {lowStock && !q && !section && !publisher ? "No hay productos visibles con stock bajo." : q || section || lowStock || publisher ? "No hay productos con ese filtro." : "Todavía no cargaste productos."}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-16">Foto</TableHead>
                <TableHead>Nombre</TableHead>
                <TableHead>Categoría</TableHead>
                <TableHead className="text-right">Precio</TableHead>
                <TableHead className="text-center">{sortHeader("stock", "Stock")}</TableHead>
                <TableHead>{sortHeader("estado", "Estado")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((p) => (
                <TableRow key={p.id} className="relative cursor-pointer hover:bg-muted">
                  <TableCell>
                    <div className="relative size-12 overflow-hidden rounded border bg-muted">
                      {p.image && (
                        <Image
                          src={productImageUrl(p.image)}
                          alt=""
                          fill
                          sizes="48px"
                          className="object-cover"
                        />
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="w-[41%] min-w-48 font-medium whitespace-normal">
                    {/* El ::after estira el link a toda la fila: se puede clickear en cualquier lado. */}
                    <Link href={`/admin/productos/${p.id}`} className="after:absolute after:inset-0">
                      {p.name}
                    </Link>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {SECTION_LABELS[p.section]} · {p.category}
                  </TableCell>
                  <TableCell className="text-right">{formatPrice(p.price)}</TableCell>
                  {/* Por encima del link de la fila, para que tocar acá no abra el producto. */}
                  <TableCell className="relative z-10 cursor-default text-center">
                    <StockCell id={p.id} name={p.name} stock={p.stock} lowStockThreshold={LOW_STOCK_THRESHOLD} />
                  </TableCell>
                  <TableCell>
                    {p.active ? (
                      <Badge variant="secondary">Visible</Badge>
                    ) : (
                      <Badge variant="outline">Oculto</Badge>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <StockSaveBar />
    </div>
  );
}
