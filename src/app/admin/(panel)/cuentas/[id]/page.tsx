import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { accountLedger, getAccount } from "@/lib/funds";
import { formatPrice } from "@/lib/format";
import { formatDateTime } from "@/lib/order-rules";
import { cn } from "@/lib/utils";
import { DeleteFundMovementButton, SetBalanceForm } from "../forms";

export default async function FundAccountPage({ params }: PageProps<"/admin/cuentas/[id]">) {
  await requireAdmin();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const account = await getAccount(id);
  if (!account) notFound();

  const { entries, balance } = await accountLedger(account);
  // De la más nueva a la más vieja.
  const rows = entries.toReversed();

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/admin/cuentas" className="text-sm text-muted-foreground hover:underline">
          ← Cuentas
        </Link>
        <h1 className="text-2xl font-semibold">
          {account.name}
          {account.kind === "banco" && " (banco)"}
        </h1>
      </div>

      <section className="grid gap-4 rounded-xl border p-4 sm:grid-cols-[1fr_auto]">
        <div>
          <p className="text-sm text-muted-foreground">Saldo</p>
          <p className={cn("text-3xl font-semibold tabular-nums", balance < 0 && "text-destructive")}>{formatPrice(balance)}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Saldo inicial {formatPrice(account.openingBalance)} el {formatDateTime(account.openingAt)}.
            {account.kind === "banco"
              ? " Suma solo lo cobrado por transferencia, tarjeta y Mercado Pago."
              : " Suma solo lo que se lleva de la caja."}
          </p>
        </div>
        <SetBalanceForm accountId={account.id} current={balance} />
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Movimientos</h2>
        <ul className="divide-y rounded-lg border text-sm">
          {rows.map((r, i) => {
            const content = (
              <>
                <span className="w-28 text-muted-foreground">{formatDateTime(r.at)}</span>
                <span className="min-w-40 flex-1">
                  {r.label}
                  {r.detail && <span className="text-muted-foreground"> · {r.detail}</span>}
                </span>
                <span
                  className={cn(
                    "w-28 text-right tabular-nums",
                    r.amount > 0 ? "text-green-700 dark:text-green-400" : "text-red-700 dark:text-red-400",
                  )}
                >
                  {r.amount > 0 ? "+" : "−"} {formatPrice(Math.abs(r.amount))}
                </span>
                <span className="w-28 text-right text-muted-foreground tabular-nums">{formatPrice(r.after)}</span>
              </>
            );
            return (
              <li key={i} className="flex items-center gap-3">
                {r.href ? (
                  <Link href={r.href} className="flex flex-1 flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 hover:bg-muted/50">
                    {content}
                  </Link>
                ) : (
                  <div className="flex flex-1 flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">{content}</div>
                )}
                <span className="w-6 pr-3">{r.movementId && <DeleteFundMovementButton id={r.movementId} />}</span>
              </li>
            );
          })}
          <li className="flex items-center gap-3 px-3 py-2 text-muted-foreground">
            <span className="w-28">{formatDateTime(account.openingAt)}</span>
            <span className="flex-1">Saldo inicial</span>
            <span className="w-28" />
            <span className="w-28 text-right tabular-nums">{formatPrice(account.openingBalance)}</span>
            <span className="w-6" />
          </li>
        </ul>
      </section>
    </div>
  );
}
