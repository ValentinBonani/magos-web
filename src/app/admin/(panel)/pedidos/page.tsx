import { and, desc, eq, inArray, sql } from "drizzle-orm";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { db } from "@/db";
import { orderItems, orderPayments, orders, type Channel, type OrderStatus } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { formatPrice } from "@/lib/format";
import { COUNTER_PAYMENT_LABELS, formatDateTime, NEEDS_ATTENTION, PAYMENT_LABELS } from "@/lib/order-rules";
import { StatusBadge } from "./status-badge";

const FILTERS: { key: string; label: string; statuses: OrderStatus[] | null; channel?: Channel }[] = [
  { key: "atender", label: "Para atender", statuses: NEEDS_ATTENTION },
  {
    key: "activos",
    label: "Activos",
    statuses: ["pendiente_pago", "comprobante_recibido", "pendiente_confirmacion", "pendiente_mp", "confirmado", "pagado", "listo_para_retirar"],
  },
  { key: "entregados", label: "Entregados (web)", statuses: ["entregado"], channel: "web" },
  { key: "mostrador", label: "Mostrador", statuses: null, channel: "mostrador" },
  { key: "cancelados", label: "Cancelados", statuses: ["cancelado"] },
  { key: "todos", label: "Todos", statuses: null },
];

export default async function OrdersPage({ searchParams }: PageProps<"/admin/pedidos">) {
  await requireAdmin();
  const sp = await searchParams;
  const filter = FILTERS.find((f) => f.key === sp.estado) ?? FILTERS[0];
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const qNumber = Number(q.replace(/^#/, ""));

  const rows = await db
    .select()
    .from(orders)
    .where(
      and(
        filter.statuses ? inArray(orders.status, filter.statuses) : undefined,
        filter.channel ? eq(orders.channel, filter.channel) : undefined,
        q
          ? Number.isInteger(qNumber) && qNumber > 0
            ? sql`(${orders.number} = ${qNumber} or ${orders.invoiceNumber} ilike ${`%${q}%`})`
            : sql`(extensions.unaccent(${orders.customerName}) ilike extensions.unaccent(${`%${q}%`}) or ${orders.customerEmail} ilike ${`%${q}%`} or ${orders.invoiceNumber} ilike ${`%${q}%`})`
          : undefined,
      ),
    )
    .orderBy(desc(orders.createdAt))
    .limit(200);
  // Un solo producto: su nombre (con ×N si lleva varias unidades). Varios: cuántos distintos.
  const items = rows.length
    ? await db
        .select({ orderId: orderItems.orderId, name: orderItems.name, quantity: orderItems.quantity })
        .from(orderItems)
        .where(inArray(orderItems.orderId, rows.map((o) => o.id)))
    : [];
  const itemsByOrder = new Map<string, typeof items>();
  for (const i of items) itemsByOrder.set(i.orderId, [...(itemsByOrder.get(i.orderId) ?? []), i]);
  const productsLabel = (id: string) => {
    const own = itemsByOrder.get(id) ?? [];
    if (own.length === 0) return "—";
    if (own.length > 1) return `${own.length} productos`;
    return own[0].quantity > 1 ? `${own[0].name} ×${own[0].quantity}` : own[0].name;
  };

  // Ventas del mostrador pagadas con varios medios: "Efectivo + Transferencia".
  const counterIds = rows.filter((o) => o.channel === "mostrador").map((o) => o.id);
  const payments = counterIds.length
    ? await db
        .select({ orderId: orderPayments.orderId, method: orderPayments.method })
        .from(orderPayments)
        .where(inArray(orderPayments.orderId, counterIds))
    : [];
  const counterMethods = (id: string, fallback: (typeof rows)[number]["paymentMethod"]) => {
    const own = payments.filter((p) => p.orderId === id);
    return (own.length ? own.map((p) => p.method) : [fallback]).map((m) => COUNTER_PAYMENT_LABELS[m]).join(" + ");
  };

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Pedidos</h1>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1">
          {FILTERS.map((f) => (
            <Link
              key={f.key}
              href={`/admin/pedidos?estado=${f.key}`}
              className={buttonVariants({ variant: f.key === filter.key ? "secondary" : "ghost", size: "sm" })}
            >
              {f.label}
            </Link>
          ))}
        </div>
        <form className="ml-auto flex gap-2">
          <input type="hidden" name="estado" value={filter.key} />
          <input
            name="q"
            defaultValue={q}
            placeholder="N° de pedido o factura, nombre o email"
            className="h-8 w-60 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring"
          />
          <button type="submit" className={buttonVariants({ variant: "outline", size: "sm" })}>
            Buscar
          </button>
        </form>
      </div>

      {rows.length === 0 ? (
        <p className="py-12 text-center text-muted-foreground">No hay pedidos en esta lista.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Pedido</TableHead>
                <TableHead>Fecha</TableHead>
                <TableHead>Cliente</TableHead>
                <TableHead>Productos</TableHead>
                <TableHead>Pago</TableHead>
                <TableHead>Factura</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead>Estado</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((o) => (
                <TableRow key={o.id} className="relative cursor-pointer hover:bg-muted">
                  <TableCell className="font-medium">
                    {/* El ::after estira el link a toda la fila: se puede clickear en cualquier lado. */}
                    <Link href={`/admin/pedidos/${o.id}`} className="after:absolute after:inset-0">
                      #{o.number}
                    </Link>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{formatDateTime(o.createdAt)}</TableCell>
                  {/* En el mostrador a veces es una nota larga: hasta dos renglones (entero en el detalle). */}
                  <TableCell className="max-w-44 min-w-28 whitespace-normal">
                    <span className="line-clamp-2 break-words">{o.customerName}</span>
                  </TableCell>
                  <TableCell className="max-w-64 min-w-40 whitespace-normal">{productsLabel(o.id)}</TableCell>
                  <TableCell className="max-w-44 min-w-28 whitespace-normal text-muted-foreground">
                    {o.channel === "mostrador" ? `Mostrador · ${counterMethods(o.id, o.paymentMethod)}` : `${PAYMENT_LABELS[o.paymentMethod]}${o.giftCardAmount > 0 && o.paymentMethod !== "giftcard" ? " + Gift card" : ""}`}
                  </TableCell>
                  <TableCell className="max-w-36 whitespace-normal break-words text-muted-foreground">{o.invoiceNumber ?? "—"}</TableCell>
                  <TableCell className="text-right">{formatPrice(o.total)}</TableCell>
                  <TableCell>
                    <StatusBadge status={o.status} channel={o.channel} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
