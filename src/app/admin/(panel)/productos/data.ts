import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { categories, productImages, products, publishers } from "@/db/schema";

// El producto con las rutas de sus fotos en orden, o null si no existe.
export async function getProductWithImages(id: string) {
  if (!z.uuid().safeParse(id).success) return null;
  const [[product], images] = await Promise.all([
    db.select().from(products).where(eq(products.id, id)).limit(1),
    db
      .select({ path: productImages.path })
      .from(productImages)
      .where(eq(productImages.productId, id))
      .orderBy(asc(productImages.position)),
  ]);
  return product ? { product, imagePaths: images.map((i) => i.path) } : null;
}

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
