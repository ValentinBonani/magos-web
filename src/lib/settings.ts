import { eq } from "drizzle-orm";
import { db } from "@/db";
import { settings, type PaymentMethod } from "@/db/schema";

export async function getSettings() {
  const [row] = await db.select().from(settings).where(eq(settings.id, 1)).limit(1);
  return (
    row ?? {
      id: 1,
      transferDiscountPercent: 10,
      cashDiscountPercent: 15,
      whatsappButton: true,
      constructionBanner: true,
      giftCardAmounts: [20000, 50000, 100000],
      giftCardMin: 10000,
      giftCardMax: 300000,
      lowStockReportDay: null,
      lowStockReportIds: [],
    }
  );
}

// Mismos descuentos en la web y en el mostrador; Mercado Pago y tarjeta, sin descuento. Lo
// que se paga con gift card lleva el de transferencia.
export function discountFor(
  method: PaymentMethod,
  s: { transferDiscountPercent: number; cashDiscountPercent: number },
) {
  if (method === "transferencia" || method === "giftcard") return s.transferDiscountPercent;
  if (method === "efectivo") return s.cashDiscountPercent;
  return 0;
}
