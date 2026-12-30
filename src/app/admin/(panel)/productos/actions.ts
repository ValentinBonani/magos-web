"use server";

import { eq, inArray, like, or } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import sharp from "sharp";
import { z } from "zod";
import { db } from "@/db";
import { categories, productImages, products, publishers } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { MAX_MARGIN_PERCENT, salePrice } from "@/lib/pricing";
import { slugify } from "@/lib/slug";
import { PRODUCT_IMAGES_BUCKET } from "@/lib/storage";
import { createAdminClient } from "@/lib/supabase/admin";

// ---------- Fotos ----------

const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

export type UploadResult = { path: string } | { error: string };

// Sube una foto. Se re-procesa siempre en el servidor: valida que sea una imagen,
// la endereza, la achica a 1600px como máximo, le quita los metadatos y la guarda
// en WebP.
export async function uploadProductImage(formData: FormData): Promise<UploadResult> {
  await requireAdmin();

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "No llegó la foto." };
  if (file.size > MAX_UPLOAD_BYTES) return { error: "La foto es demasiado grande." };

  let webp: Buffer;
  try {
    webp = await sharp(Buffer.from(await file.arrayBuffer()))
      .rotate()
      .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    return { error: "No se pudo leer la imagen. Probá con una foto JPG o PNG." };
  }

  const path = `${crypto.randomUUID()}.webp`;
  const { error } = await createAdminClient()
    .storage.from(PRODUCT_IMAGES_BUCKET)
    .upload(path, webp, { contentType: "image/webp", cacheControl: "31536000" });
  if (error) return { error: "No se pudo guardar la foto. Probá de nuevo." };

  return { path };
}

// Llamar después de guardar o borrar: un producto duplicado comparte las fotos con el
// original, así que solo se borran del storage las que ya no usa ninguno.
async function removeUnusedImageFiles(paths: string[]) {
  if (paths.length === 0) return;
  const used = new Set(
    (await db.select({ path: productImages.path }).from(productImages).where(inArray(productImages.path, paths))).map(
      (r) => r.path,
    ),
  );
  const unused = paths.filter((p) => !used.has(p));
  if (unused.length > 0) await createAdminClient().storage.from(PRODUCT_IMAGES_BUCKET).remove(unused);
}

// ---------- Productos ----------

export type ProductFormState = {
  error?: string;
  fieldErrors?: Partial<Record<string, string>>;
};

// "15.000" o "$ 15000" -> 15000. Vacío -> undefined.
const toInt = (v: unknown) => {
  const s = String(v ?? "").replace(/[^\d]/g, "");
  return s === "" ? undefined : Number(s);
};

const optionalInt = (label: string, max: number) =>
  z.preprocess(
    toInt,
    z.number().int().min(1, `${label}: mínimo 1.`).max(max, `${label}: máximo ${max}.`).optional(),
  );

const productSchema = z
  .object({
    name: z.string().trim().min(2, "El nombre es obligatorio.").max(120, "Nombre muy largo."),
    description: z.string().trim().min(1, "La descripción es obligatoria.").max(5000),
    categoryId: z.uuid("Elegí una categoría."),
    cost: z.preprocess(
      toInt,
      z
        .number({ error: "El precio de adquisición es obligatorio." })
        .int()
        .min(1, "El precio de adquisición tiene que ser mayor a 0."),
    ),
    marginPercent: z.preprocess(
      (v) => (String(v ?? "").trim() === "" ? undefined : Number(v)),
      z
        .number({ error: "El % de ganancia es obligatorio." })
        .int("Tiene que ser un número entero.")
        .min(0, "No puede ser negativo.")
        .max(MAX_MARGIN_PERCENT, `Máximo ${MAX_MARGIN_PERCENT}%.`),
    ),
    stock: z.preprocess(
      (v) => toInt(v) ?? 0,
      z.number().int().min(0).max(100000),
    ),
    minPlayers: optionalInt("Jugadores mínimos", 100),
    maxPlayers: optionalInt("Jugadores máximos", 100),
    minAge: optionalInt("Edad mínima", 99),
    minDuration: optionalInt("Duración mínima", 1440),
    maxDuration: optionalInt("Duración máxima", 1440),
    weightGrams: optionalInt("Peso (g)", 50000),
    heightCm: optionalInt("Alto (cm)", 200),
    widthCm: optionalInt("Ancho (cm)", 200),
    lengthCm: optionalInt("Largo (cm)", 200),
    publisher: z
      .string()
      .trim()
      .max(80)
      .transform((s) => s || undefined)
      .optional(),
    active: z.boolean(),
    images: z
      .array(z.string().regex(/^[0-9a-f-]{36}\.webp$/))
      .min(1, "Subí al menos una foto.")
      .max(10, "Máximo 10 fotos."),
  })
  .refine(
    (p) => !p.minPlayers || !p.maxPlayers || p.minPlayers <= p.maxPlayers,
    { path: ["maxPlayers"], message: "Tiene que ser mayor o igual a los mínimos." },
  )
  .refine(
    (p) => !p.minDuration || !p.maxDuration || p.minDuration <= p.maxDuration,
    { path: ["maxDuration"], message: "Tiene que ser mayor o igual a la mínima." },
  );

function parseProductForm(formData: FormData) {
  let images: unknown = [];
  try {
    images = JSON.parse(String(formData.get("images") ?? "[]"));
  } catch {}

  return productSchema.safeParse({
    name: formData.get("name"),
    description: formData.get("description"),
    categoryId: formData.get("categoryId"),
    cost: formData.get("cost"),
    marginPercent: formData.get("marginPercent"),
    stock: formData.get("stock"),
    minPlayers: formData.get("minPlayers"),
    maxPlayers: formData.get("maxPlayers"),
    minAge: formData.get("minAge"),
    minDuration: formData.get("minDuration"),
    maxDuration: formData.get("maxDuration"),
    weightGrams: formData.get("weightGrams"),
    heightCm: formData.get("heightCm"),
    widthCm: formData.get("widthCm"),
    lengthCm: formData.get("lengthCm"),
    publisher: formData.get("publisher") ?? "",
    active: formData.get("active") === "on",
    images,
  });
}

function validationError(error: z.ZodError): ProductFormState {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    fieldErrors[key] ??= issue.message;
  }
  return { error: "Revisá los campos marcados.", fieldErrors };
}

async function categoryExists(id: string) {
  const [row] = await db
    .select({ id: categories.id })
    .from(categories)
    .where(eq(categories.id, id))
    .limit(1);
  return Boolean(row);
}

// La editorial tiene que estar en la lista de Editoriales. Al editar, se acepta la que
// ya tenía el producto aunque no esté en la lista.
async function publisherAllowed(name: string | undefined, current?: string | null) {
  if (!name || name === current) return true;
  const [row] = await db
    .select({ id: publishers.id })
    .from(publishers)
    .where(eq(publishers.name, name))
    .limit(1);
  return Boolean(row);
}

// Datos a guardar: el precio de venta sale del costo y el % de ganancia. Si no hay
// editorial se guarda null (para poder sacarla al editar).
function productValues(data: Omit<z.infer<typeof productSchema>, "images">) {
  return {
    ...data,
    publisher: data.publisher ?? null,
    minPlayers: data.minPlayers ?? null,
    maxPlayers: data.maxPlayers ?? null,
    minAge: data.minAge ?? null,
    minDuration: data.minDuration ?? null,
    maxDuration: data.maxDuration ?? null,
    weightGrams: data.weightGrams ?? null,
    heightCm: data.heightCm ?? null,
    widthCm: data.widthCm ?? null,
    lengthCm: data.lengthCm ?? null,
    price: salePrice(data.cost, data.marginPercent),
  };
}

const PUBLISHER_MISSING = { fieldErrors: { publisher: "Esa editorial ya no existe." } };

// Slug único: "catan", "catan-2", "catan-3"...
async function uniqueSlug(name: string) {
  const base = slugify(name) || "producto";
  const taken = new Set(
    (
      await db
        .select({ slug: products.slug })
        .from(products)
        .where(or(eq(products.slug, base), like(products.slug, `${base}-%`)))
    ).map((r) => r.slug),
  );
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}

export async function createProduct(
  _prev: ProductFormState,
  formData: FormData,
): Promise<ProductFormState> {
  await requireAdmin();

  const parsed = parseProductForm(formData);
  if (!parsed.success) return validationError(parsed.error);
  const { images, ...data } = parsed.data;
  if (!(await categoryExists(data.categoryId))) {
    return { fieldErrors: { categoryId: "La categoría ya no existe." } };
  }
  if (!(await publisherAllowed(data.publisher))) return PUBLISHER_MISSING;

  const slug = await uniqueSlug(data.name);
  await db.transaction(async (tx) => {
    const [product] = await tx
      .insert(products)
      .values({ ...productValues(data), slug })
      .returning({ id: products.id });
    await tx
      .insert(productImages)
      .values(images.map((path, position) => ({ productId: product.id, path, position })));
  });

  revalidatePath("/", "layout");
  redirect("/admin/productos?guardado=1");
}

export async function updateProduct(
  id: string,
  _prev: ProductFormState,
  formData: FormData,
): Promise<ProductFormState> {
  await requireAdmin();

  const parsed = parseProductForm(formData);
  if (!parsed.success) return validationError(parsed.error);
  const { images, ...data } = parsed.data;
  if (!(await categoryExists(data.categoryId))) {
    return { fieldErrors: { categoryId: "La categoría ya no existe." } };
  }
  const [current] = await db
    .select({ publisher: products.publisher })
    .from(products)
    .where(eq(products.id, id))
    .limit(1);
  if (!current) return { error: "El producto ya no existe." };
  if (!(await publisherAllowed(data.publisher, current.publisher))) return PUBLISHER_MISSING;

  const oldPaths = await db.transaction(async (tx) => {
    const updated = await tx
      .update(products)
      .set(productValues(data))
      .where(eq(products.id, id))
      .returning({ id: products.id });
    if (updated.length === 0) return null;

    const old = await tx
      .select({ path: productImages.path })
      .from(productImages)
      .where(eq(productImages.productId, id));
    await tx.delete(productImages).where(eq(productImages.productId, id));
    await tx
      .insert(productImages)
      .values(images.map((path, position) => ({ productId: id, path, position })));
    return old.map((r) => r.path);
  });
  if (oldPaths === null) return { error: "El producto ya no existe." };

  // Borrar del storage las fotos que se sacaron.
  await removeUnusedImageFiles(oldPaths.filter((p) => !images.includes(p)));

  revalidatePath("/", "layout");
  redirect("/admin/productos?guardado=1");
}

export async function deleteProduct(id: string) {
  await requireAdmin();

  const paths = await db.transaction(async (tx) => {
    const imgs = await tx
      .select({ path: productImages.path })
      .from(productImages)
      .where(eq(productImages.productId, id));
    await tx.delete(products).where(eq(products.id, id));
    return imgs.map((r) => r.path);
  });
  await removeUnusedImageFiles(paths);

  revalidatePath("/", "layout");
  redirect("/admin/productos?borrado=1");
}

// ---------- Stock desde la lista ----------

const stockChangesSchema = z
  .array(z.object({ id: z.uuid(), from: z.number().int(), to: z.number().int().min(0).max(100000) }))
  .min(1)
  .max(1000)
  .refine((list) => new Set(list.map((c) => c.id)).size === list.length);

export type SaveStockResult =
  | { ok: true }
  | { error: string }
  // Productos cuyo stock ya no es `from` (null: borrado). No se guardó ningún cambio.
  | { conflicts: { id: string; stock: number | null }[] };

// Guarda todos los cambios o ninguno. Si el stock de alguno cambió desde que se editó
// (una venta, por ejemplo) no lo pisa: devuelve el actual para volver a confirmar.
export async function saveStock(changes: { id: string; from: number; to: number }[]): Promise<SaveStockResult> {
  await requireAdmin();
  const parsed = stockChangesSchema.safeParse(changes);
  if (!parsed.success) return { error: "Hay un cambio de stock inválido. Descartalo y probá de nuevo." };

  const conflicts = await db.transaction(async (tx) => {
    const rows = await tx
      .select({ id: products.id, stock: products.stock })
      .from(products)
      .where(inArray(products.id, parsed.data.map((c) => c.id)))
      .orderBy(products.id)
      .for("update");
    const current = new Map(rows.map((r) => [r.id, r.stock]));
    const changed = parsed.data
      .filter((c) => current.get(c.id) !== c.from)
      .map((c) => ({ id: c.id, stock: current.get(c.id) ?? null }));
    if (changed.length > 0) return changed;

    for (const c of parsed.data) {
      await tx.update(products).set({ stock: c.to }).where(eq(products.id, c.id));
    }
    return [];
  });
  if (conflicts.length > 0) return { conflicts };

  revalidatePath("/", "layout");
  return { ok: true };
}
