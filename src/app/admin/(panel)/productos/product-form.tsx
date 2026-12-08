"use client";

import Link from "next/link";
import { startTransition, useActionState, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  isGameSection,
  SECTION_LABELS,
  SECTIONS,
  type Category,
  type Product,
  type Publisher,
} from "@/db/schema";
import { formatPrice } from "@/lib/format";
import { MAX_MARGIN_PERCENT, salePrice } from "@/lib/pricing";
import type { ProductFormState } from "./actions";
import { ImageUploader } from "./image-uploader";

type Props = {
  action: (state: ProductFormState, formData: FormData) => Promise<ProductFormState>;
  categories: Pick<Category, "id" | "name" | "section">[];
  publishers: Pick<Publisher, "name" | "marginPercent">[];
  product?: Product;
  imagePaths?: string[];
};

const selectClass =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

// "15.000" o "$ 15000" -> 15000. Vacío o inválido -> null.
function readInt(text: string) {
  const s = text.replace(/[^\d]/g, "");
  return s === "" ? null : Number(s);
}

function FieldError({ message }: { message?: string }) {
  return message ? <p className="text-sm text-destructive">{message}</p> : null;
}

export function ProductForm({ action, categories, publishers, product, imagePaths = [] }: Props) {
  const [state, formAction, pending] = useActionState(action, {});
  const errors = state.fieldErrors ?? {};

  const defaultMargin = (publisher: string) =>
    publishers.find((p) => p.name === publisher)?.marginPercent;
  const [categoryId, setCategoryId] = useState(product?.categoryId ?? "");
  const showGameFields = isGameSection(categories.find((c) => c.id === categoryId)?.section);
  const [publisher, setPublisher] = useState(product?.publisher ?? "");
  const [cost, setCost] = useState(product?.cost != null ? String(product.cost) : "");
  const [margin, setMargin] = useState(() => {
    const m = product?.marginPercent ?? defaultMargin(product?.publisher ?? "");
    return m != null ? String(m) : "";
  });
  // Si el producto tiene una editorial que no está en la lista, se muestra igual.
  const publisherOptions =
    product?.publisher && !publishers.some((p) => p.name === product.publisher)
      ? [...publishers, { name: product.publisher, marginPercent: null }]
      : publishers;

  const costValue = readInt(cost);
  const marginValue = margin.trim() === "" ? null : Number(margin);
  const computedPrice =
    costValue && marginValue != null && Number.isInteger(marginValue) && marginValue >= 0
      ? salePrice(costValue, marginValue)
      : null;

  function handlePublisherChange(value: string) {
    setPublisher(value);
    // Al elegir editorial se carga su % por defecto (se puede cambiar después).
    const m = defaultMargin(value);
    if (m != null) setMargin(String(m));
  }

  // Se envía con onSubmit (y no con action={...}) para que React no vacíe el
  // formulario después de enviarlo: si hay errores, lo cargado se mantiene.
  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <Card>
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2 md:col-span-2">
            <Label htmlFor="name">Nombre *</Label>
            <Input id="name" name="name" defaultValue={product?.name} required />
            <FieldError message={errors.name} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="categoryId">Categoría *</Label>
            <select
              id="categoryId"
              name="categoryId"
              defaultValue={product?.categoryId ?? ""}
              onChange={(e) => setCategoryId(e.target.value)}
              required
              className={selectClass}
            >
              <option value="" disabled>
                Elegí una categoría
              </option>
              {SECTIONS.map((section) => (
                <optgroup key={section} label={SECTION_LABELS[section]}>
                  {categories
                    .filter((c) => c.section === section)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
            <FieldError message={errors.categoryId} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="publisher">Editorial</Label>
            <select
              id="publisher"
              name="publisher"
              value={publisher}
              onChange={(e) => handlePublisherChange(e.target.value)}
              className={selectClass}
            >
              <option value="">Sin editorial</option>
              {publisherOptions.map((p) => (
                <option key={p.name} value={p.name}>
                  {p.name}
                  {p.marginPercent != null ? ` (${p.marginPercent}%)` : ""}
                </option>
              ))}
            </select>
            <p className="text-xs text-muted-foreground">
              Se agregan en{" "}
              <Link href="/admin/editoriales" className="underline">
                Editoriales
              </Link>
              .
            </p>
            <FieldError message={errors.publisher} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="cost">Precio de adquisición (pesos) *</Label>
            <Input
              id="cost"
              name="cost"
              inputMode="numeric"
              value={cost}
              onChange={(e) => setCost(e.target.value)}
              placeholder="15000"
              required
            />
            <FieldError message={errors.cost} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="marginPercent">% de ganancia *</Label>
            <Input
              id="marginPercent"
              name="marginPercent"
              type="number"
              min={0}
              max={MAX_MARGIN_PERCENT}
              step={1}
              value={margin}
              onChange={(e) => setMargin(e.target.value)}
              placeholder="30"
              required
            />
            <FieldError message={errors.marginPercent} />
          </div>

          <div className="space-y-1 rounded-lg bg-muted px-3 py-2 text-sm md:col-span-2">
            <p>
              Precio de venta:{" "}
              <span className="font-semibold">
                {computedPrice != null ? formatPrice(computedPrice) : "—"}
              </span>
            </p>
            {product && product.cost == null && (
              <p className="text-xs text-muted-foreground">
                Este producto todavía no tiene precio de adquisición. Hoy se vende a{" "}
                {formatPrice(product.price)}; al guardar, el precio de venta pasa a ser el
                calculado.
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="stock">Stock</Label>
            <Input
              id="stock"
              name="stock"
              type="number"
              min={0}
              defaultValue={product?.stock ?? 0}
            />
            <p className="text-xs text-muted-foreground">
              Disponible para vender. Lo reservado en pedidos ya está descontado.
            </p>
            <FieldError message={errors.stock} />
          </div>

          <div className="space-y-2 md:col-span-2">
            <Label htmlFor="description">Descripción *</Label>
            <Textarea
              id="description"
              name="description"
              rows={6}
              defaultValue={product?.description}
              required
            />
            <FieldError message={errors.description} />
          </div>

          {/* Solo para juegos de mesa y de rol. Oculto y deshabilitado (no se envía, así
              que se guarda vacío) en Magic, Pokémon y Accesorios. */}
          <fieldset
            disabled={!showGameFields}
            hidden={!showGameFields}
            className="grid min-w-0 grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5 md:col-span-2"
          >
            <div className="space-y-2">
              <Label htmlFor="minPlayers">Jugadores mín.</Label>
              <Input
                id="minPlayers"
                name="minPlayers"
                type="number"
                min={1}
                defaultValue={product?.minPlayers ?? ""}
              />
              <FieldError message={errors.minPlayers} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="maxPlayers">Jugadores máx.</Label>
              <Input
                id="maxPlayers"
                name="maxPlayers"
                type="number"
                min={1}
                defaultValue={product?.maxPlayers ?? ""}
              />
              <FieldError message={errors.maxPlayers} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="minAge">Edad mínima</Label>
              <Input
                id="minAge"
                name="minAge"
                type="number"
                min={1}
                defaultValue={product?.minAge ?? ""}
              />
              <FieldError message={errors.minAge} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="minDuration">Duración mín. (minutos)</Label>
              <Input
                id="minDuration"
                name="minDuration"
                type="number"
                min={1}
                defaultValue={product?.minDuration ?? ""}
              />
              <FieldError message={errors.minDuration} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="maxDuration">Duración máx. (minutos)</Label>
              <Input
                id="maxDuration"
                name="maxDuration"
                type="number"
                min={1}
                defaultValue={product?.maxDuration ?? ""}
              />
              <FieldError message={errors.maxDuration} />
            </div>
          </fieldset>

          {/* Para cotizar envíos por Correo Argentino (todas las secciones). */}
          <fieldset className="grid min-w-0 grid-cols-2 gap-4 sm:grid-cols-4 md:col-span-2">
            <legend className="mb-2 text-sm font-medium">Paquete para envíos</legend>
            <div className="space-y-2">
              <Label htmlFor="weightGrams">Peso (g)</Label>
              <Input id="weightGrams" name="weightGrams" type="number" min={1} max={50000} defaultValue={product?.weightGrams ?? ""} />
              <FieldError message={errors.weightGrams} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="heightCm">Alto (cm)</Label>
              <Input id="heightCm" name="heightCm" type="number" min={1} max={200} defaultValue={product?.heightCm ?? ""} />
              <FieldError message={errors.heightCm} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="widthCm">Ancho (cm)</Label>
              <Input id="widthCm" name="widthCm" type="number" min={1} max={200} defaultValue={product?.widthCm ?? ""} />
              <FieldError message={errors.widthCm} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="lengthCm">Largo (cm)</Label>
              <Input id="lengthCm" name="lengthCm" type="number" min={1} max={200} defaultValue={product?.lengthCm ?? ""} />
              <FieldError message={errors.lengthCm} />
            </div>
            <p className="col-span-full text-xs text-muted-foreground">
              Medidas de la caja. Sin peso y medidas el producto no se puede enviar por correo.
            </p>
          </fieldset>

          <label className="flex items-center gap-2 text-sm md:col-span-2">
            <input
              type="checkbox"
              name="active"
              defaultChecked={product?.active ?? true}
              className="size-4 accent-primary"
            />
            Visible en la tienda
          </label>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-2">
          <Label>Fotos *</Label>
          <ImageUploader initialPaths={imagePaths} error={errors.images} />
        </CardContent>
      </Card>

      {state.error && <p className="text-sm text-destructive">{state.error}</p>}

      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Guardando…" : "Guardar"}
        </Button>
        <Link href="/admin/productos" className={buttonVariants({ variant: "ghost" })}>
          Cancelar
        </Link>
      </div>
    </form>
  );
}
