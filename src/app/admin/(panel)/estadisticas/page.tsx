import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireAdmin } from "@/lib/auth";
import { formatPrice } from "@/lib/format";
import {
  argentinaToday,
  productSales,
  profitSummary,
  resolvePeriod,
  salesChart,
  salesSummary,
  STATS_CHANNELS,
  type ChannelTotals,
  type StatsChannel,
  type TopProduct,
} from "@/lib/stats";
import { Change, PeriodPicker } from "./period";
import { SalesChart } from "./sales-chart";

const TOP_LIMIT = 10;

const CHANNEL_LABELS: Record<StatsChannel, string> = { web: "Web", mostrador: "Mostrador", mesas: "Mesas" };

// Un valor por canal, ya formateado.
function byChannel(fn: (c: StatsChannel) => string) {
  return Object.fromEntries(STATS_CHANNELS.map((c) => [c, fn(c)])) as Record<StatsChannel, string>;
}

const average = (t: ChannelTotals) => (t.count > 0 ? Math.round(t.amount / t.count) : 0);

function StatTile(props: {
  title: string;
  value: string;
  now: number;
  before: number;
  prevLabel: string;
  parts: Record<StatsChannel, string>;
  note?: string;
}) {
  return (
    <Card>
      <CardContent className="space-y-1">
        <p className="text-sm text-muted-foreground">{props.title}</p>
        <p className="text-3xl font-semibold tabular-nums">{props.value}</p>
        <Change now={props.now} before={props.before} prevLabel={props.prevLabel} empty="Sin ventas" />
        <p className="pt-1 text-xs text-muted-foreground">
          {STATS_CHANNELS.map((c) => `${CHANNEL_LABELS[c]} ${props.parts[c]}`).join(" · ")}
        </p>
        {props.note && <p className="text-xs text-amber-700 dark:text-amber-400">{props.note}</p>}
      </CardContent>
    </Card>
  );
}

function TopTable({ title, rows, by }: { title: string; rows: TopProduct[]; by: "units" | "amount" }) {
  return (
    <Card>
      <CardContent className="space-y-2">
        <h2 className="text-lg font-semibold">{title}</h2>
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">No hubo ventas en este período.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-8">#</TableHead>
                <TableHead>Producto</TableHead>
                <TableHead className="text-right">{by === "units" ? "Unidades" : "Plata"}</TableHead>
                <TableHead className="text-right">{by === "units" ? "Plata" : "Unidades"}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r, i) => (
                <TableRow key={r.productId ?? r.name}>
                  <TableCell className="text-muted-foreground">{i + 1}</TableCell>
                  <TableCell className="max-w-56 truncate whitespace-normal">
                    {r.productId ? (
                      <Link href={`/admin/productos/${r.productId}`} className="hover:underline">
                        {r.name}
                      </Link>
                    ) : (
                      <span title="Producto borrado">{r.name}</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums">
                    {by === "units" ? r.units : formatPrice(r.amount)}
                  </TableCell>
                  <TableCell className="text-right text-muted-foreground tabular-nums">
                    {by === "units" ? formatPrice(r.amount) : r.units}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

export default async function StatsPage({ searchParams }: PageProps<"/admin/estadisticas">) {
  await requireAdmin();
  const params = await searchParams;
  const today = argentinaToday();
  const period = resolvePeriod(params, today);

  const [summary, prev, profit, prevProfit, chart, products] = await Promise.all([
    salesSummary(period.from, period.to),
    salesSummary(period.prevFrom, period.prevTo),
    profitSummary(period.from, period.to),
    profitSummary(period.prevFrom, period.prevTo),
    salesChart(period.from, period.to),
    productSales(period.from, period.to),
  ]);

  const byUnits = [...products].sort((a, b) => b.units - a.units || b.amount - a.amount).slice(0, TOP_LIMIT);
  const byAmount = [...products].sort((a, b) => b.amount - a.amount || b.units - a.units).slice(0, TOP_LIMIT);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Estadísticas</h1>
        <p className="text-sm text-muted-foreground">
          Pedidos web cobrados (pagados, listos para retirar o entregados), ventas del
          mostrador y mesas cobradas, por fecha del pedido (las mesas, por la hora en que se
          liberaron). Montos con descuento y sin envío. En la ganancia, los turnos de las
          mesas cuentan completos. Más vendidos: solo productos (sin consumibles ni turnos).
          Las gift cards suman el día que se venden y dan ganancia cuando se usan.
        </p>
      </div>

      <PeriodPicker basePath="/admin/estadisticas" period={period} today={today} invalidRange={params.periodo === "rango" && period.key !== "rango"} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile
          title="Total vendido"
          value={formatPrice(summary.all.amount)}
          now={summary.all.amount}
          before={prev.all.amount}
          prevLabel={period.prevLabel}
          parts={byChannel((c) => formatPrice(summary[c].amount))}
        />
        <StatTile
          title="Ganancia"
          value={formatPrice(profit.all.profit)}
          now={profit.all.profit}
          before={prevProfit.all.profit}
          prevLabel={period.prevLabel}
          parts={byChannel((c) => formatPrice(profit[c].profit))}
          note={
            profit.all.uncovered > 0
              ? `No incluye ${formatPrice(profit.all.uncovered)} vendidos de productos o consumibles sin costo cargado.`
              : undefined
          }
        />
        <StatTile
          title="Ventas"
          value={String(summary.all.count)}
          now={summary.all.count}
          before={prev.all.count}
          prevLabel={period.prevLabel}
          parts={byChannel((c) => String(summary[c].count))}
        />
        <StatTile
          title="Ticket promedio"
          value={formatPrice(average(summary.all))}
          now={average(summary.all)}
          before={average(prev.all)}
          prevLabel={period.prevLabel}
          parts={byChannel((c) => formatPrice(average(summary[c])))}
        />
      </div>

      <Card>
        <CardContent>
          <SalesChart bars={chart.bars} unit={chart.unit} />
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <TopTable title="Más vendidos (unidades)" rows={byUnits} by="units" />
        <TopTable title="Más vendidos (plata)" rows={byAmount} by="amount" />
      </div>
    </div>
  );
}
