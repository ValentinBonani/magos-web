import { asc } from "drizzle-orm";
import { db } from "@/db";
import { categories, publishers } from "@/db/schema";

// Datos que necesita el formulario de producto.
export async function getProductFormData() {
  const [categoryRows, publisherRows] = await Promise.all([
    db
      .select({ id: categories.id, name: categories.name, section: categories.section })
      .from(categories)
      .orderBy(asc(categories.name)),
    db
      .select({ name: publishers.name, marginPercent: publishers.marginPercent })
      .from(publishers)
      .orderBy(asc(publishers.name)),
  ]);

  return { categories: categoryRows, publishers: publisherRows };
}
