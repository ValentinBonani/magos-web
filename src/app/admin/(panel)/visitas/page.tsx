import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireAdmin } from "@/lib/auth";
import { PAGE_LABELS } from "@/lib/analytics";
import {
  loadVisits,
  MIN_VIEWS_WITHOUT_SALES,
  top,
  topSearches,
  topViewedEvents,
  topViewedProducts,
  viewedWithoutSales,
  visitsChart,
  visitTotals,
} from "@/lib/analytics-stats";
import { formatPrice } from "@/lib/format";
import { formatDateTime } from "@/lib/order-rules";
import { argentinaToday, resolvePeriod } from "@/lib/stats";
import { Change, PeriodPicker } from "../estadisticas/period";
import { VisitsChart } from "./visits-chart";

const number = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 });
const percent = (part: number, total: number) => (total > 0 ? `${number.format((100 * part) / total)}%` : "—");

const SOURCE_LABELS: Record<string, string> = {
  directo: "Directo (sin origen conocido)",
  instagram: "Instagram",
  facebook: "Facebook",
  whatsapp: "WhatsApp",
  google: "Google",
  otro: "Otro",
};

function Tile(props: { title: string; value: string; note: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardContent className="space-y-1">
        <p className="text-sm text-muted-foreground">{props.title}</p>
        <p className="text-3xl font-semibold">{props.value}</p>
        {props.children}
        <p className="pt-1 text-xs text-muted-foreground">{props.note}</p>
      </CardContent>
    </Card>
  );
}

// Barras horizontales sobre el total de visitas, con el número siempre a la vista.
function Bars({ rows, total }: { rows: { label: string; value: number }[]; total: number }) {
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.label} className="space-y-1 text-sm">
          <div className="flex justify-between gap-2">
            <span>{r.label}</span>
            <span className="tabular-nums">
              <span className="font-medium">{number.format(r.value)}</span>{" "}
              <span className="inline-block w-14 text-right text-muted-foreground">{percent(r.value, total)}</span>
            </span>
          </div>
          <div className="h-2 rounded-r-[4px] bg-muted">
            <div className="h-full rounded-r-[4px] bg-primary" style={{ width: `${total > 0 ? (100 * r.value) / total : 0}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

type Row = { key: string; name: React.ReactNode; values: (string | number)[] };

function List(props: { title: string; note?: string; empty: string; columns: string[]; rows: Row[] }) {
  return (
    <Card>
      <CardContent className="space-y-2">
        <h2 className="text-lg font-semibold">{props.title}</h2>
        {props.note && <p className="text-xs text-muted-foreground">{props.note}</p>}
        {props.rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">{props.empty}</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                {props.columns.map((c, i) => (
                  <TableHead key={c} className={i > 0 ? "text-right" : undefined}>
                    {c}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {props.rows.map((r) => (
                <TableRow key={r.key}>
                  <TableCell className="whitespace-normal">{r.name}</TableCell>
                  {r.values.map((v, i) => (
                    <TableCell key={i} className={i === 0 ? "text-right font-medium tabular-nums" : "text-right text-muted-foreground tabular-nums"}>
                      {v}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

export default async function VisitsPage({ searchParams }: PageProps<"/admin/visitas">) {
  await requireAdmin();
  const params = await searchParams;
  const today = argentinaToday();
  const period = resolvePeriod(params, today);
  const { from, to } = period;

  const [data, prevData, chart] = await Promise.all([
    loadVisits(from, to),
    loadVisits(period.prevFrom, period.prevTo),
    visitsChart(from, to),
  ]);
  const [viewed, viewedEvents, unsold] = await Promise.all([
    topViewedProducts(data),
    topViewedEvents(data),
    viewedWithoutSales(data, from, to),
  ]);
  const totals = visitTotals(data);
  const prev = visitTotals(prevData);
  const conversion = (t: typeof totals) => (t.visitas > 0 ? t.pedido / t.visitas : 0);
  const change = { prevLabel: period.prevLabel, empty: "Sin datos" };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Visitas</h1>
        <p className="text-sm text-muted-foreground">
          Qué hace la gente en la tienda. Son visitas, no personas: si alguien entra tres veces, cuenta tres. No se
          cuentan los bots conocidos ni los navegadores con la sesión del panel iniciada. Se registra desde el
          26/12/2026.
        </p>
      </div>

      <PeriodPicker
        basePath="/admin/visitas"
        period={period}
        today={today}
        invalidRange={params.periodo === "rango" && period.key !== "rango"}
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Tile title="Visitas" value={number.format(totals.visitas)} note={`${percent(totals.celular, totals.visitas)} desde el celular`}>
          <Change now={totals.visitas} before={prev.visitas} {...change} />
        </Tile>
        <Tile
          title="Páginas vistas"
          value={number.format(totals.paginas)}
          note={`${totals.visitas > 0 ? number.format(totals.paginas / totals.visitas) : "—"} por visita`}
        >
          <Change now={totals.paginas} before={prev.paginas} {...change} />
        </Tile>
        <Tile title="Visitas con pedido" value={number.format(totals.pedido)} note="Pedidos hechos, aunque después no se paguen">
          <Change now={totals.pedido} before={prev.pedido} {...change} empty="Sin pedidos" />
        </Tile>
        <Tile title="Conversión" value={percent(totals.pedido, totals.visitas)} note="De cada 100 visitas, cuántas hacen un pedido">
          <Change now={conversion(totals)} before={conversion(prev)} {...change} empty="Sin pedidos" />
        </Tile>
      </div>

      <Card>
        <CardContent>
          <VisitsChart bars={chart.bars} unit={chart.unit} />
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardContent className="space-y-3">
            <h2 className="text-lg font-semibold">Camino a la compra</h2>
            <Bars
              total={totals.visitas}
              rows={[
                { label: "Entraron a la web", value: totals.visitas },
                { label: "Vieron un producto", value: totals.producto },
                { label: "Agregaron al carrito", value: totals.carrito },
                { label: "Llegaron al checkout", value: totals.checkout },
                { label: "Hicieron un pedido", value: totals.pedido },
              ]}
            />
            <p className="text-xs text-muted-foreground">
              Sobre el total de visitas. Con pocas visitas, los porcentajes cambian mucho de un día a otro.
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="space-y-3">
            <h2 className="text-lg font-semibold">Contacto</h2>
            <Bars
              total={totals.visitas}
              rows={[
                { label: "Tocaron WhatsApp", value: totals.whatsapp },
                { label: "Tocaron Instagram", value: totals.instagram },
                { label: "Tocaron cómo llegar", value: totals.mapa },
                { label: "Tocaron el email", value: totals.email },
                { label: "Mandaron un encargo", value: totals.encargo },
              ]}
            />
          </CardContent>
        </Card>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <List
          title="Buscaron y no encontraron"
          note="Candidatos para traer. También puede ser un nombre mal escrito."
          empty="No hubo búsquedas sin resultados en este período."
          columns={["Búsqueda", "Visitas"]}
          rows={topSearches(data, { missing: true }).map((s) => ({ key: s.key, name: s.key, values: [s.visits] }))}
        />
        <List
          title="Lo más buscado"
          empty="No hubo búsquedas en este período."
          columns={["Búsqueda", "Visitas", "Resultados"]}
          rows={topSearches(data, { missing: false }).map((s) => ({ key: s.key, name: s.key, values: [s.visits, s.extra] }))}
        />
        <List
          title="Productos más vistos"
          empty="Nadie vio productos en este período."
          columns={["Producto", "Visitas", "Al carrito", "Stock hoy"]}
          rows={viewed.map((p) => ({
            key: p.id,
            name: (
              <Link href={`/admin/productos/${p.id}`} className="hover:underline">
                {p.name}
              </Link>
            ),
            values: [p.views, p.carts, p.stock === 0 ? "Agotado" : p.stock],
          }))}
        />
        <List
          title="Muy vistos y sin ventas"
          note={`Con stock, ${MIN_VIEWS_WITHOUT_SALES} visitas o más y ninguna venta en el período (web o local). Conviene revisar precio, fotos y descripción.`}
          empty="Ningún producto está en esta situación."
          columns={["Producto", "Visitas", "Al carrito", "Precio"]}
          rows={unsold.map((p) => ({
            key: p.id,
            name: (
              <Link href={`/admin/productos/${p.id}`} className="hover:underline">
                {p.name}
              </Link>
            ),
            values: [p.views, p.carts, formatPrice(p.price)],
          }))}
        />
        <List
          title="Eventos y mesas más vistos"
          empty="Nadie vio eventos en este período."
          columns={["Evento", "Visitas", "WhatsApp"]}
          rows={viewedEvents.map((e) => ({
            key: e.id,
            name: (
              <>
                <Link href={`/admin/eventos/${e.id}`} className="hover:underline">
                  {e.title}
                </Link>{" "}
                <span className="text-xs text-muted-foreground">{formatDateTime(e.startsAt)}</span>
              </>
            ),
            values: [e.views, e.whatsapp],
          }))}
        />
        <List
          title="De dónde llegan"
          empty="No hubo visitas en este período."
          columns={["Origen", "Visitas", "Con pedido"]}
          rows={top(data.origen).map((s) => ({ key: s.key, name: SOURCE_LABELS[s.key] ?? s.key, values: [s.visits, s.extra] }))}
        />
        <List
          title="Campañas"
          note="Links terminados en ?utm_source=instagram&utm_campaign=nombre"
          empty="Nadie entró por un link de campaña en este período."
          columns={["Campaña", "Visitas", "Con pedido"]}
          rows={top(data.campania).map((c) => ({ key: c.key, name: c.key, values: [c.visits, c.extra] }))}
        />
        <List
          title="Otras páginas"
          empty="No hubo visitas en este período."
          columns={["Página", "Visitas"]}
          rows={top(data.pagina).map((p) => ({ key: p.key, name: PAGE_LABELS[p.key] ?? p.key, values: [p.visits] }))}
        />
      </div>
    </div>
  );
}
