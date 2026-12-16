import Link from "next/link";
import { getOpenShift } from "@/lib/cash";

// Aviso en Mostrador y Mesas cuando no hay caja abierta: se puede cobrar igual, pero
// queda "fuera de turno".
export async function CashClosedBanner() {
  if (await getOpenShift()) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-amber-500/50 bg-amber-500/10 px-3 py-2 text-sm">
      <span className="font-semibold text-amber-800 dark:text-amber-300">Caja cerrada.</span>
      <span>Lo que cobres ahora queda fuera de turno.</span>
      <Link href="/admin/caja" className="font-medium text-primary hover:underline">
        Abrir caja →
      </Link>
    </div>
  );
}
