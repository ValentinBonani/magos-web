import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireAdmin } from "@/lib/auth";
import { formatPrice } from "@/lib/format";
import { DEFAULT_RESTOCK_PERIOD, loadRestock, RESTOCK_PERIODS, type RestockPeriod } from "@/lib/restock";
import { cn } from "@/lib/utils";
import { AutoSubmitSelect } from "../productos/auto-submit-select";

const monthsLabel = (m: number) => (m === 1 ? "1 mes" : `${m} meses`);

export default async function RestockPage({ searchParams }: PageProps<"/admin/reposicion">) {
  await requireAdmin();
  const sp = await searchParams;
  const months = RESTOCK_PERIODS.find((m) => String(m) === sp.meses) ?? DEFAULT_RESTOCK_PERIOD;
  const { groups: allGroups, missingSearches } = await loadRestock(months as RestockPeriod);
  // Filtro por editorial / grupo (?grupo=<key>). Si ya no tiene nada para reponer, se ven todas.
  const selected = allGroups.find((g) => g.key === sp.grupo)?.key ?? "";
  const groups = selected ? allGroups.filter((g) => g.key === selected) : allGroups;
  const periodHref = (m: number) =>
    `/admin/reposicion?meses=${m}${selected ? `&grupo=${encodeURIComponent(selected)}` : ""}`;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Reposición</h1>
        <p className="text-sm text-muted-foreground">
          Productos visibles con 1 unidad o menos, o a los que el stock no les alcanza para un mes al ritmo de
          venta del período. Primero lo que más se vendió. La cantidad sugerida cubre 2 meses de ventas.
          Las visitas son a la página del producto en los últimos 30 días.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <form className="flex items-center gap-2">
          <input type="hidden" name="meses" value={months} />
          <AutoSubmitSelect
            name="grupo"
            defaultValue={selected}
            aria-label="Editorial"
            className="h-8 rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <option value="">Todas las editoriales ({allGroups.length})</option>
            {[...allGroups]
              .sort((a, b) => a.label.localeCompare(b.label))
              .map((g) => (
                <option key={g.key} value={g.key}>
                  {g.label} ({g.items.length + g.unmatchedRequests.length})
                </option>
              ))}
          </AutoSubmitSelect>
          <noscript>
            <button type="submit" className={buttonVariants({ variant: "outline", size: "sm" })}>
              Filtrar
            </button>
          </noscript>
        </form>
        <div className="flex flex-wrap items-center gap-1">
          <span className="mr-1 text-sm text-muted-foreground">Ventas de los últimos</span>
          {RESTOCK_PERIODS.map((m) => (
            <Link
              key={m}
              href={periodHref(m)}
              className={buttonVariants({ variant: m === months ? "secondary" : "ghost", size: "sm" })}
            >
              {monthsLabel(m)}
            </Link>
          ))}
        </div>
      </div>

      {groups.length === 0 ? (
        <p className="py-12 text-center text-muted-foreground">No hay nada para reponer.</p>
      ) : (
        groups.map((g) => (
          <section key={g.key} className="space-y-2">
            <h2 className="flex flex-wrap items-baseline gap-x-2 text-lg font-semibold">
              {g.label}
              <span className="text-sm font-normal text-muted-foreground">
                · {g.sold === 1 ? "1 vendido" : `${g.sold} vendidos`} en {monthsLabel(months)}
                {g.suggestedCost > 0 && <> · pedido sugerido: {formatPrice(g.suggestedCost)} de costo</>}
              </span>
            </h2>

            {g.items.length > 0 && (
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Producto</TableHead>
                      <TableHead className="text-right">Stock</TableHead>
                      <TableHead className="text-right">Vendidos</TableHead>
                      <TableHead className="text-right">Visitas</TableHead>
                      <TableHead className="text-right">Sugerido</TableHead>
                      <TableHead className="text-right">Costo</TableHead>
                      <TableHead>Encargos</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {g.items.map((i) => (
                      <TableRow
                        key={i.id}
                        className={cn("relative cursor-pointer hover:bg-muted", i.sold === 0 && "text-muted-foreground")}
                      >
                        <TableCell className="font-medium">
                          {/* El ::after estira el link a toda la fila. */}
                          <Link href={`/admin/productos/${i.id}`} className="after:absolute after:inset-0">
                            {i.name}
                          </Link>
                        </TableCell>
                        <TableCell className={cn("text-right", i.stock === 0 && i.sold > 0 && "font-medium text-destructive")}>
                          {i.stock === 0 ? "Agotado" : i.stock}
                        </TableCell>
                        <TableCell className="text-right">{i.sold}</TableCell>
                        <TableCell className="text-right">{i.views}</TableCell>
                        <TableCell className="text-right font-medium">{i.sold > 0 ? i.suggested : "—"}</TableCell>
                        <TableCell className="text-right">{i.cost ? formatPrice(i.cost) : "—"}</TableCell>
                        <TableCell>
                          {i.requests > 0 && (
                            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">
                              {i.requests === 1 ? "1 encargo" : `${i.requests} encargos`}
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}

            {g.unmatchedRequests.length > 0 && (
              <div className="rounded-lg border border-dashed p-3 text-sm">
                <p className="font-medium">
                  Encargos de productos que no tenemos{" "}
                  <Link href="/admin/encargos" className="font-normal text-primary hover:underline">
                    (ver encargos)
                  </Link>
                </p>
                <ul className="mt-1 text-muted-foreground">
                  {g.unmatchedRequests.map((r) => (
                    <li key={r.name}>
                      {r.name} — {r.count === 1 ? "1 persona" : `${r.count} personas`}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        ))
      )}

      {!selected && missingSearches.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">Buscaron y no encontraron</h2>
          <p className="text-sm text-muted-foreground">
            Búsquedas de la web sin resultados en los últimos 30 días, de productos que no tenemos. Puede haber nombres
            mal escritos.
          </p>
          <ul className="divide-y rounded-lg border text-sm">
            {missingSearches.map((s) => (
              <li key={s.query} className="flex justify-between gap-2 px-3 py-2">
                <span className="font-medium">{s.query}</span>
                <span className="text-muted-foreground">{s.visits === 1 ? "1 visita" : `${s.visits} visitas`}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
