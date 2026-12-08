import type { Metadata } from "next";
import { mercadoPagoEnabled } from "@/lib/mercadopago";
import { getSettings } from "@/lib/settings";
import { CartView } from "./cart-view";

export const metadata: Metadata = { title: "Carrito — Magos del Sur" };

export default async function CartPage() {
  const settings = await getSettings();
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-3xl font-semibold">Carrito</h1>
      <CartView
        transferDiscount={settings.transferDiscountPercent}
        cashDiscount={settings.cashDiscountPercent}
        mercadoPagoEnabled={mercadoPagoEnabled()}
      />
    </div>
  );
}
