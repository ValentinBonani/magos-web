import type { Channel, OrderStatus } from "@/db/schema";
import { STATUS_LABELS } from "@/lib/order-rules";
import { cn } from "@/lib/utils";

const TONES: Record<OrderStatus, string> = {
  pendiente_pago: "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200",
  comprobante_recibido: "bg-blue-100 text-blue-900 dark:bg-blue-900/40 dark:text-blue-200",
  pendiente_confirmacion: "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200",
  pendiente_mp: "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200",
  confirmado: "bg-blue-100 text-blue-900 dark:bg-blue-900/40 dark:text-blue-200",
  pagado: "bg-blue-100 text-blue-900 dark:bg-blue-900/40 dark:text-blue-200",
  listo_para_retirar: "bg-violet-100 text-violet-900 dark:bg-violet-900/40 dark:text-violet-200",
  entregado: "bg-green-100 text-green-900 dark:bg-green-900/40 dark:text-green-200",
  cancelado: "bg-muted text-muted-foreground",
};

// Las ventas del mostrador solo pueden estar vendidas o anuladas.
const COUNTER_LABELS: Partial<Record<OrderStatus, string>> = { entregado: "Vendido", cancelado: "Anulada" };

export function StatusBadge({ status, channel = "web" }: { status: OrderStatus; channel?: Channel }) {
  const label = (channel === "mostrador" && COUNTER_LABELS[status]) || STATUS_LABELS[status];
  return (
    <span className={cn("inline-flex rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", TONES[status])}>
      {label}
    </span>
  );
}
