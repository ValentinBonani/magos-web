import type { GiftCardStatus } from "@/lib/gift-cards";
import { cn } from "@/lib/utils";

export const GIFT_CARD_STATUS: Record<GiftCardStatus, { label: string; className: string }> = {
  activa: { label: "Con saldo", className: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300" },
  agotada: { label: "Usada", className: "bg-muted text-muted-foreground" },
  pendiente: { label: "Esperando pago", className: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300" },
  anulada: { label: "Anulada", className: "bg-destructive/10 text-destructive" },
};

export function GiftCardStatusBadge({ status }: { status: GiftCardStatus }) {
  const { label, className } = GIFT_CARD_STATUS[status];
  return <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", className)}>{label}</span>;
}

const formatter = new Intl.DateTimeFormat("es-AR", {
  timeZone: "America/Argentina/Buenos_Aires",
  day: "numeric",
  month: "numeric",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

// Con año: como no vencen, puede haber de varios años atrás.
export const formatCardDate = (date: Date) => formatter.format(date);
