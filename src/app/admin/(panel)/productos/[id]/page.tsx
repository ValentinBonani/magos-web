import Link from "next/link";
import { notFound } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth";
import { updateProduct } from "../actions";
import { getProductFormData, getProductWithImages } from "../data";
import { ProductForm } from "../product-form";
import { DeleteProductButton } from "./delete-button";

export default async function EditProductPage({ params }: PageProps<"/admin/productos/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const [found, { categories, publishers }] = await Promise.all([getProductWithImages(id), getProductFormData()]);
  if (!found) notFound();
  const { product, imagePaths } = found;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Editar producto</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/admin/productos/nuevo?duplicar=${product.id}`} className={buttonVariants({ variant: "outline" })}>
            Duplicar
          </Link>
          <DeleteProductButton id={product.id} name={product.name} />
        </div>
      </div>
      <ProductForm
        action={updateProduct.bind(null, product.id)}
        categories={categories}
        publishers={publishers}
        product={product}
        imagePaths={imagePaths}
      />
    </div>
  );
}
