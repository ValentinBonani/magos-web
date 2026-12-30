import { and, asc, desc, eq, gte, inArray, sql } from "drizzle-orm";
import Link from "next/link";
import { db } from "@/db";
import {
  consumables,
  orderPayments,
  orders,
  products,
  sessionPayments,
  tableSessions,
  type PaymentMethod,
} from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { formatPrice } from "@/lib/format";
import { COUNTER_PAYMENT_LABELS, formatDateTime } from "@/lib/order-rules";
import { compareNames } from "@/lib/play-tables";
import { getSettings } from "@/lib/settings";
import { StatusBadge } from "../pedidos/status-badge";
import { CashClosedBanner } from "../caja/closed-banner";
import { CounterForm } from "./counter-form";

// Comienzo del día de hoy en horario de Argentina.
const startOfToday = sql`date_trunc('day', now() at time zone 'America/Argentina/Buenos_Aires') at time zone 'America/Argentina/Buenos_Aires'`;

export default async function CounterPage() {
  await requireAdmin();
  const [catalog, menu, settings, today, tablesToday] = await Promise.all([
    db
      .select({ id: products.id, name: products.name, price: products.price, cost: products.cost, stock: products.stock, active: products.active })
      .from(products)
      .orderBy(asc(products.name)),
    db.select({ id: consumables.id, name: consumables.name, price: consumables.price }).from(consumables),
    getSettings(),
    db
      .select()
      .from(orders)
      .where(and(eq(orders.channel, "mostrador"), sql`${orders.createdAt} >= ${startOfToday}`))
      .orderBy(desc(orders.createdAt)),
    // Mesas cobradas hoy (por la hora en que se liberaron).
    db
      .select({ id: tableSessions.id, total: tableSessions.total })
      .from(tableSessions)
      .where(and(eq(tableSessions.status, "cerrada"), gte(tableSessions.closedAt, startOfToday))),
  ]);
  menu.sort(compareNames);
  const tablePayments = tablesToday.length
    ? await db
        .select({ method: sessionPayments.method, amount: sessionPayments.amount })
        .from(sessionPayments)
        .where(inArray(sessionPayments.sessionId, tablesToday.map((t) => t.id)))
    : [];

  // Cómo se cobró cada venta (puede haber varios medios).
  const payments = today.length
    ? await db
        .select({ orderId: orderPayments.orderId, method: orderPayments.method, amount: orderPayments.amount })
        .from(orderPayments)
        .where(inArray(orderPayments.orderId, today.map((o) => o.id)))
    : [];
  const methodsOf = (o: (typeof today)[number]) => {
    const own = payments.filter((p) => p.orderId === o.id);
    return own.length ? own : [{ orderId: o.id, method: o.paymentMethod, amount: o.total }];
  };

  const sold = today.filter((o) => o.status === "entregado");
  const byMethod = new Map<PaymentMethod, number>();
  for (const o of sold) for (const p of methodsOf(o)) byMethod.set(p.method, (byMethod.get(p.method) ?? 0) + p.amount);
  // Lo pagado con gift card va aparte y no suma: esa plata entró, y se facturó, al venderla.
  const takeGift = (map: Map<PaymentMethod, number>) => {
    const gift = map.get("giftcard") ?? 0;
    map.delete("giftcard");
    return gift;
  };
  const giftToday = takeGift(byMethod);
  const totalToday = sold.reduce((sum, o) => sum + o.total, 0) - giftToday;
  const paidWithGift = (o: (typeof today)[number]) => methodsOf(o).every((p) => p.method === "giftcard");

  const tablesByMethod = new Map<PaymentMethod, number>();
  for (const p of tablePayments) tablesByMethod.set(p.method, (tablesByMethod.get(p.method) ?? 0) + p.amount);
  const giftTables = takeGift(tablesByMethod);
  const tablesTotal = tablesToday.reduce((sum, t) => sum + (t.total ?? 0), 0) - giftTables;

  // Total del día del local (mostrador + mesas), por medio de pago: para facturar.
  const dayByMethod = new Map(byMethod);
  for (const [m, amount] of tablesByMethod) dayByMethod.set(m, (dayByMethod.get(m) ?? 0) + amount);

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-semibold">Mostrador</h1>
      <CashClosedBanner />

      <CounterForm
        products={catalog}
        consumables={menu}
        transferDiscount={settings.transferDiscountPercent}
        cashDiscount={settings.cashDiscountPercent}
        giftCardLimits={{ amounts: settings.giftCardAmounts, min: settings.giftCardMin, max: settings.giftCardMax }}
      />

      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h2 className="text-xl font-semibold">Ventas de hoy</h2>
          <p className="text-sm text-muted-foreground">
            {sold.length} {sold.length === 1 ? "venta" : "ventas"} · {formatPrice(totalToday)}
            {[...byMethod].map(([method, total]) => ` · ${COUNTER_PAYMENT_LABELS[method]} ${formatPrice(total)}`)}
            {giftToday > 0 && ` · aparte, con gift card ${formatPrice(giftToday)}`}
          </p>
        </div>
        {today.length === 0 ? (
          <p className="text-sm text-muted-foreground">Todavía no hay ventas hoy.</p>
        ) : (
          <ul className="divide-y rounded-lg border text-sm">
            {today.map((o) => (
              <li key={o.id}>
                <Link href={`/admin/pedidos/${o.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2 hover:bg-muted/50">
                  <span className="font-medium">#{o.number}</span>
                  <span className="text-muted-foreground">{formatDateTime(o.createdAt)}</span>
                  <span>
                    {methodsOf(o).length === 1
                      ? COUNTER_PAYMENT_LABELS[o.paymentMethod]
                      : methodsOf(o)
                          .map((p) => `${COUNTER_PAYMENT_LABELS[p.method]} ${formatPrice(p.amount)}`)
                          .join(" + ")}
                  </span>
                  {o.customerName !== "Mostrador" && <span className="text-muted-foreground">{o.customerName}</span>}
                  {o.status === "entregado" && !(paidWithGift(o) && !o.invoiceNumber) && (
                    <span className={o.invoiceNumber ? "text-muted-foreground" : "text-amber-700 dark:text-amber-400"}>
                      {o.invoiceNumber ? `Factura ${o.invoiceNumber}` : "Sin factura"}
                    </span>
                  )}
                  <span className="ml-auto font-medium">{formatPrice(o.total)}</span>
                  <StatusBadge status={o.status} channel={o.channel} />
                </Link>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-muted-foreground">
          Para anular una venta, abrila. Todas las ventas quedan también en Pedidos → Mostrador.
        </p>
      </section>

      <section className="space-y-2">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h2 className="text-xl font-semibold">Mesas de hoy</h2>
          <p className="text-sm text-muted-foreground">
            {tablesToday.length} {tablesToday.length === 1 ? "mesa cobrada" : "mesas cobradas"} · {formatPrice(tablesTotal)}
            {[...tablesByMethod].map(([method, total]) => ` · ${COUNTER_PAYMENT_LABELS[method]} ${formatPrice(total)}`)}
            {giftTables > 0 && ` · aparte, con gift card ${formatPrice(giftTables)}`}
          </p>
          <Link href="/admin/mesas/historial" className="text-sm text-primary hover:underline">
            Ver detalle
          </Link>
        </div>
      </section>

      <section className="space-y-2 rounded-xl border p-4">
        <h2 className="text-xl font-semibold">Total del día (mostrador + mesas)</h2>
        <p className="text-2xl font-semibold">{formatPrice(totalToday + tablesTotal)}</p>
        {dayByMethod.size > 0 && (
          <p className="text-sm text-muted-foreground">
            {[...dayByMethod].map(([method, total]) => `${COUNTER_PAYMENT_LABELS[method]} ${formatPrice(total)}`).join(" · ")}
          </p>
        )}
        {giftToday + giftTables > 0 && (
          <p className="text-sm text-muted-foreground">
            Aparte se usaron {formatPrice(giftToday + giftTables)} de gift cards. No suman ni se facturan: se facturaron al
            venderlas.
          </p>
        )}
      </section>
    </div>
  );
}
