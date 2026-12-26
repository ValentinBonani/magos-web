import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { createProduct } from "../actions";
import { getProductFormData, getProductWithImages } from "../data";
import { ProductForm } from "../product-form";

// Con ?duplicar=<id>, el formulario arranca con los datos y las fotos de ese producto
// (ej.: el mismo juego en otro idioma), menos el stock.
export default async function NewProductPage({ searchParams }: PageProps<"/admin/productos/nuevo">) {
  await requireAdmin();
  const { duplicar } = await searchParams;
  const [source, { categories, publishers }] = await Promise.all([
    typeof duplicar === "string" ? getProductWithImages(duplicar) : null,
    getProductFormData(),
  ]);
  if (duplicar && !source) notFound();

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{source ? "Duplicar producto" : "Nuevo producto"}</h1>
      {source && (
        <p className="rounded-lg bg-primary/10 px-3 py-2 text-sm">
          Copia de <span className="font-medium">{source.product.name}</span>. Cambiale el nombre para distinguirlos (por
          ejemplo, agregando el idioma) y cargá su stock, que arranca en 0. Se crea recién al guardar.
        </p>
      )}
      <ProductForm
        key={source?.product.id ?? "nuevo"}
        action={createProduct}
        categories={categories}
        publishers={publishers}
        product={source ? { ...source.product, stock: 0 } : undefined}
        imagePaths={source?.imagePaths}
      />
    </div>
  );
}
