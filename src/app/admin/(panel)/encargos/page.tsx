import { asc, desc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { db } from "@/db";
import { PRODUCT_REQUEST_STATUSES, productRequests, products, publishers, type ProductRequestStatus } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { formatDateTime } from "@/lib/order-rules";
import { groupKey } from "@/lib/product-requests";
import { requestWhatsappUrl } from "@/lib/request-whatsapp";
import { siteUrl } from "@/lib/site";
import { restoreRequest } from "./actions";
import { NewRequestForm } from "./new-request-form";
import { PendingGroups, type PublisherGroup, type RequestItem } from "./pending-groups";

const TABS: { key: ProductRequestStatus; label: string }[] = [
  { key: "pendiente", label: "Pendientes" },
  { key: "avisado", label: "Avisados" },
  { key: "descartado", label: "Descartados" },
];

const originProduct = alias(products, "origin_product");
const notifiedProduct = alias(products, "notified_product");

export default async function ProductRequestsPage({ searchParams }: PageProps<"/admin/encargos">) {
  await requireAdmin();
  const sp = await searchParams;
  const status = PRODUCT_REQUEST_STATUSES.find((s) => s === sp.estado) ?? "pendiente";

  const rows = await db
    .select({
      request: productRequests,
      currentPublisher: publishers.name,
      origin: { name: originProduct.name, slug: originProduct.slug, id: originProduct.id },
      notified: { name: notifiedProduct.name, slug: notifiedProduct.slug },
    })
    .from(productRequests)
    .leftJoin(publishers, eq(publishers.id, productRequests.publisherId))
    .leftJoin(originProduct, eq(originProduct.id, productRequests.productId))
    .leftJoin(notifiedProduct, eq(notifiedProduct.id, productRequests.notifiedProductId))
    .where(eq(productRequests.status, status))
    .orderBy(status === "pendiente" ? asc(productRequests.createdAt) : desc(productRequests.updatedAt))
    .limit(500);

  const baseUrl = siteUrl();

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Encargos</h1>
        <p className="text-sm text-muted-foreground">
          Productos que pidieron los clientes desde la web (
          <Link href="/encargar" target="_blank" className="hover:underline">
            /encargar
          </Link>
          ) o que se cargaron acá. Agrupados por editorial y por producto, para saber qué conseguir.
        </p>
      </div>

      <NewRequestForm
        publishers={await db.select({ id: publishers.id, name: publishers.name }).from(publishers).orderBy(asc(publishers.name))}
      />

      <div className="flex flex-wrap gap-1">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/admin/encargos?estado=${t.key}`}
            className={buttonVariants({ variant: t.key === status ? "secondary" : "ghost", size: "sm" })}
          >
            {t.label}
          </Link>
        ))}
      </div>

      {rows.length === 0 ? (
        <p className="py-12 text-center text-muted-foreground">No hay encargos en esta lista.</p>
      ) : status === "pendiente" ? (
        <PendingGroups groups={groupRequests(rows)} catalog={await catalogForPicker()} baseUrl={baseUrl} />
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Encargado</TableHead>
                <TableHead>Producto</TableHead>
                <TableHead>Cliente</TableHead>
                <TableHead>{status === "avisado" ? "Aviso" : "Motivo"}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(({ request: r, currentPublisher, notified }) => (
                <TableRow key={r.id}>
                  <TableCell className="whitespace-nowrap text-muted-foreground">{formatDateTime(r.createdAt)}</TableCell>
                  <TableCell>
                    <p className="font-medium">{r.productName}</p>
                    <p className="text-xs text-muted-foreground">{currentPublisher ?? r.publisherName ?? "Sin editorial"}</p>
                  </TableCell>
                  <TableCell>
                    <p>{r.customerName || <span className="text-muted-foreground">Sin nombre</span>}</p>
                    <p className="text-xs text-muted-foreground">
                      {[r.customerEmail, r.customerPhone].filter(Boolean).join(" · ") || "Sin contacto"}
                    </p>
                  </TableCell>
                  <TableCell className="text-sm">
                    {status === "avisado" ? (
                      <div className="space-y-1">
                        <p className="text-muted-foreground">
                          {r.notifiedAt && formatDateTime(r.notifiedAt)}
                          {r.notifiedByEmail && " · email enviado"}
                        </p>
                        {notified?.slug && (
                          <Link href={`/producto/${notified.slug}`} target="_blank" className="text-primary hover:underline">
                            {notified.name}
                          </Link>
                        )}
                        {r.customerPhone && (
                          <a
                            href={requestWhatsappUrl(r, notified?.slug ? { name: notified.name, slug: notified.slug } : null, baseUrl)}
                            target="_blank"
                            rel="noopener"
                            className="block text-primary hover:underline"
                          >
                            Avisar por WhatsApp
                          </a>
                        )}
                      </div>
                    ) : (
                      <span className="text-muted-foreground">{r.discardReason ?? "—"}</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <form action={restoreRequest.bind(null, r.id)}>
                      <button type="submit" className={buttonVariants({ variant: "ghost", size: "sm" })}>
                        Volver a pendiente
                      </button>
                    </form>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {status === "pendiente" && rows.length > 0 && (
        <p className="text-xs text-muted-foreground">
          <Badge variant="secondary">{rows.length}</Badge> encargos pendientes. Al avisar o descartar pasan a su pestaña;
          desde ahí se pueden volver a pendiente.
        </p>
      )}
    </div>
  );
}

type Row = {
  request: typeof productRequests.$inferSelect;
  currentPublisher: string | null;
  origin: { name: string; slug: string; id: string } | null;
};

// Editorial → producto → encargos. Las editoriales de la lista se agrupan por id (con el
// nombre actual); las escritas a mano, por el texto. Las más pedidas primero y "Sin
// editorial" al final.
function groupRequests(rows: Row[]): PublisherGroup[] {
  const byPublisher = new Map<string, PublisherGroup>();
  for (const { request: r, currentPublisher, origin } of rows) {
    const label = currentPublisher ?? r.publisherName ?? "Sin editorial";
    const key = r.publisherId ?? (r.publisherName ? `txt:${groupKey(r.publisherName)}` : "none");
    let group = byPublisher.get(key);
    if (!group) {
      group = { key, label, isOther: !currentPublisher && !!r.publisherName, total: 0, products: [] };
      byPublisher.set(key, group);
    }
    const productKey = groupKey(r.productName);
    let product = group.products.find((p) => p.key === productKey);
    if (!product) {
      product = { key: productKey, label: r.productName, requests: [] };
      group.products.push(product);
    }
    const item: RequestItem = {
      id: r.id,
      productName: r.productName,
      comment: r.comment,
      customerName: r.customerName,
      customerEmail: r.customerEmail,
      customerPhone: r.customerPhone,
      createdAt: formatDateTime(r.createdAt),
      origin: origin?.id ? origin : null,
    };
    product.requests.push(item);
    group.total++;
  }

  const groups = [...byPublisher.values()];
  for (const g of groups) g.products.sort((a, b) => b.requests.length - a.requests.length || a.label.localeCompare(b.label));
  return groups.sort(
    (a, b) =>
      Number(a.key === "none") - Number(b.key === "none") || b.total - a.total || a.label.localeCompare(b.label),
  );
}

// Productos del catálogo para elegir al avisar (incluye los ocultos: se marcan).
async function catalogForPicker() {
  return db
    .select({ id: products.id, name: products.name, slug: products.slug, stock: products.stock, active: products.active })
    .from(products)
    .orderBy(asc(products.name));
}
