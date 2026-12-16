import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { featuredProducts, MAX_FEATURED, productImages, products } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { FeaturedEditor } from "./featured-editor";

export default async function FeaturedPage() {
  await requireAdmin();

  const [catalog, featured] = await Promise.all([
    db
      .select({
        id: products.id,
        name: products.name,
        price: products.price,
        stock: products.stock,
        active: products.active,
        image: productImages.path,
      })
      .from(products)
      .leftJoin(productImages, and(eq(productImages.productId, products.id), eq(productImages.position, 0)))
      .orderBy(asc(products.name)),
    db.select({ productId: featuredProducts.productId }).from(featuredProducts).orderBy(asc(featuredProducts.position)),
  ]);

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Ingresos destacados</h1>
        <p className="text-sm text-muted-foreground">
          Los productos que aparecen en la sección &quot;Ingresos destacados&quot; de la página de
          inicio, en este orden (hasta {MAX_FEATURED}). Los ocultos en la web no se muestran. Si
          quedan lugares libres, se completan con los últimos productos cargados.
        </p>
      </div>
      <FeaturedEditor catalog={catalog} initial={featured.map((f) => f.productId)} max={MAX_FEATURED} />
    </div>
  );
}
