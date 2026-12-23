import Link from "next/link";
import { EXPENSE_CATEGORIES } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import {
  accountsWithBalances,
  EXPENSE_CATEGORY_LABELS,
  expensesByCategory,
  FUND_MOVEMENT_LABELS,
  movementsBetween,
} from "@/lib/funds";
import { formatPrice } from "@/lib/format";
import { argentinaToday } from "@/lib/stats";
import { cn } from "@/lib/utils";
import { DeleteFundMovementButton, FundMovementForm } from "./forms";

const monthFormatter = new Intl.DateTimeFormat("es-AR", { timeZone: "UTC", month: "long", year: "numeric" });
const dateFormatter = new Intl.DateTimeFormat("es-AR", {
  timeZone: "America/Argentina/Buenos_Aires",
  day: "numeric",
  month: "short",
});

function addMonths(month: string, n: number) {
  const d = new Date(`${month}-01T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 7);
}

export default async function FundsPage({ searchParams }: PageProps<"/admin/cuentas">) {
  await requireAdmin();
  const { mes } = await searchParams;
  const today = argentinaToday();
  const thisMonth = today.slice(0, 7);
  const month = typeof mes === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(mes) && mes <= thisMonth ? mes : thisMonth;
  const from = new Date(`${month}-01T00:00:00-03:00`);
  const to = new Date(`${addMonths(month, 1)}-01T00:00:00-03:00`);

  const [balances, movements, expenses] = await Promise.all([
    accountsWithBalances(),
    movementsBetween(from, to),
    expensesByCategory(from, to),
  ]);
  const accounts = balances.map(({ account: { id, name, kind } }) => ({ id, name, kind }));
  const names = Object.fromEntries(accounts.map((a) => [a.id, a.name]));
  const total = balances.reduce((s, b) => s + b.balance, 0);
  const totalExpenses = expenses.reduce((s, e) => s + e.total, 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Cuentas</h1>
        <p className="text-sm text-muted-foreground">
          Dónde está la plata de Magos. No incluye el efectivo que está en la caja.
        </p>
      </div>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {balances.map(({ account, balance }) => (
          <Link key={account.id} href={`/admin/cuentas/${account.id}`} className="rounded-xl border p-4 hover:bg-muted/50">
            <p className="text-sm text-muted-foreground">
              {account.name}
              {account.kind === "banco" && " (banco)"}
            </p>
            <p className={cn("text-2xl font-semibold tabular-nums", balance < 0 && "text-destructive")}>
              {formatPrice(balance)}
            </p>
          </Link>
        ))}
        <div className="rounded-xl border bg-muted/40 p-4">
          <p className="text-sm text-muted-foreground">Total</p>
          <p className="text-2xl font-semibold tabular-nums">{formatPrice(total)}</p>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_24rem]">
        <div className="space-y-6">
          <FundMovementForm
            accounts={accounts}
            categories={EXPENSE_CATEGORIES.map((c) => ({ value: c, label: EXPENSE_CATEGORY_LABELS[c] }))}
            today={today}
          />

          <section className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-lg font-semibold">Movimientos</h2>
              <Link href={`/admin/cuentas?mes=${addMonths(month, -1)}`} className="rounded-lg border px-2 py-1 text-sm hover:bg-muted">
                ←
              </Link>
              <span className="text-sm font-medium first-letter:uppercase">
                {monthFormatter.format(new Date(`${month}-01T00:00:00Z`))}
              </span>
              {month < thisMonth && (
                <Link href={`/admin/cuentas?mes=${addMonths(month, 1)}`} className="rounded-lg border px-2 py-1 text-sm hover:bg-muted">
                  →
                </Link>
              )}
            </div>
            {movements.length === 0 ? (
              <p className="text-sm text-muted-foreground">Sin movimientos cargados este mes.</p>
            ) : (
              <ul className="divide-y rounded-lg border text-sm">
                {movements.map((m) => (
                  <li key={m.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
                    <span className="w-14 text-muted-foreground">{dateFormatter.format(m.occurredAt)}</span>
                    <span className="w-36 font-medium">
                      {FUND_MOVEMENT_LABELS[m.kind]}
                      {m.category && <span className="font-normal text-muted-foreground"> · {EXPENSE_CATEGORY_LABELS[m.category]}</span>}
                    </span>
                    <span className="min-w-40 flex-1">
                      {m.description}
                      <span className="text-muted-foreground">
                        {m.description && " · "}
                        {m.kind === "traspaso"
                          ? `${names[m.accountId]} → ${names[m.toAccountId!]}`
                          : m.kind === "gasto"
                            ? `pagó ${names[m.accountId]}`
                            : names[m.accountId]}
                      </span>
                    </span>
                    <span className="w-28 text-right tabular-nums">
                      {m.kind === "ajuste" ? (m.amount > 0 ? "+ " : "− ") : ""}
                      {formatPrice(Math.abs(m.amount))}
                    </span>
                    <DeleteFundMovementButton id={m.id} />
                  </li>
                ))}
              </ul>
            )}
            <p className="text-xs text-muted-foreground">
              Lo que se lleva cada uno de la caja y los cobros por transferencia, tarjeta y Mercado Pago se suman solos: se
              ven en el detalle de cada cuenta.
            </p>
          </section>
        </div>

        <aside className="h-fit space-y-2 rounded-xl border p-4">
          <h2 className="font-semibold first-letter:uppercase">
            Gastos de {monthFormatter.format(new Date(`${month}-01T00:00:00Z`))}
          </h2>
          <div className="space-y-1 text-sm">
            {EXPENSE_CATEGORIES.map((c) => (
              <div key={c} className="flex justify-between gap-4">
                <span>{EXPENSE_CATEGORY_LABELS[c]}</span>
                <span className="tabular-nums">{formatPrice(expenses.find((e) => e.category === c)?.total ?? 0)}</span>
              </div>
            ))}
            <div className="flex justify-between gap-4 border-t pt-1 font-semibold">
              <span>Total</span>
              <span className="tabular-nums">{formatPrice(totalExpenses)}</span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
