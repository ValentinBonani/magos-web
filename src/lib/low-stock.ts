import { and, count, eq, lte } from "drizzle-orm";
import { db } from "@/db";
import { products } from "@/db/schema";

// Alerta de stock bajo: productos visibles con 1 unidad o menos (ver requerimientos).
export const LOW_STOCK_THRESHOLD = 1;

export const lowStockCondition = and(eq(products.active, true), lte(products.stock, LOW_STOCK_THRESHOLD));

export async function countLowStock() {
  const [{ n }] = await db.select({ n: count() }).from(products).where(lowStockCondition);
  return n;
}
