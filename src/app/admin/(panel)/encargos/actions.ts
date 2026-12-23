"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { productRequests, products } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { createProductRequest, sendRequestAvailableEmail } from "@/lib/product-requests";

// noEmail: avisados que no tienen email cargado (encargos del panel): hay que avisarles
// por otro lado.
export type RequestActionState = { error?: string; ok?: boolean; emailFailed?: number; noEmail?: number };

const idsSchema = z.array(z.uuid()).min(1, "Elegí al menos un encargo.").max(200);

function refresh() {
  // El contador de pendientes está en la barra lateral de todo el panel.
  revalidatePath("/admin", "layout");
}

// ---------- Cargar un encargo desde el panel ----------

type NewRequestField = "publisher" | "otherPublisher" | "productName" | "comment" | "name" | "email" | "phone";
export type NewRequestState = { error?: string; fieldErrors?: Partial<Record<NewRequestField, string>>; ok?: boolean };

const optionalText = (max: number, message: string) => z.string().trim().max(max, message);

// Como el formulario de la web, pero el contacto es opcional (vacío = no se cargó).
const newRequestSchema = z
  .object({
    publisher: z.union([z.uuid(), z.literal("otra"), z.literal("")]),
    otherPublisher: optionalText(100, "Máximo 100 caracteres."),
    productName: z.string().trim().min(2, "Escribí qué producto busca.").max(200, "Máximo 200 caracteres."),
    comment: optionalText(500, "Máximo 500 caracteres."),
    name: optionalText(100, "Máximo 100 caracteres."),
    email: z.union([z.literal(""), z.email("Email inválido (o dejalo vacío).").trim().toLowerCase().max(200)]),
    phone: optionalText(30, "Máximo 30 caracteres.").refine(
      (v) => v === "" || v.replace(/\D/g, "").length >= 8,
      "Teléfono inválido (o dejalo vacío).",
    ),
  })
  .refine((d) => d.publisher !== "otra" || d.otherPublisher, {
    path: ["otherPublisher"],
    message: "Escribí el nombre de la editorial.",
  });

export async function createRequest(_prev: NewRequestState, formData: FormData): Promise<NewRequestState> {
  await requireAdmin();
  const parsed = newRequestSchema.safeParse({
    publisher: formData.get("publisher") ?? "",
    otherPublisher: formData.get("otherPublisher") ?? "",
    productName: formData.get("productName") ?? "",
    comment: formData.get("comment") ?? "",
    name: formData.get("name") ?? "",
    email: String(formData.get("email") ?? "").trim(),
    phone: formData.get("phone") ?? "",
  });
  if (!parsed.success) {
    const fieldErrors: NewRequestState["fieldErrors"] = {};
    for (const issue of parsed.error.issues) fieldErrors[issue.path[0] as NewRequestField] ??= issue.message;
    return { error: "Revisá los datos marcados.", fieldErrors };
  }
  const d = parsed.data;
  await createProductRequest(
    {
      publisherId: d.publisher && d.publisher !== "otra" ? d.publisher : null,
      otherPublisher: d.publisher === "otra" ? d.otherPublisher : null,
      productName: d.productName,
      comment: d.comment || null,
      productId: null,
      customerName: d.name,
      customerEmail: d.email,
      customerPhone: d.phone,
      customerIp: null,
    },
    { fromAdmin: true },
  );
  refresh();
  return { ok: true };
}

// "Ya lo tenemos": pasa los encargos pendientes a avisados y, si se pide, le manda el
// email a cada cliente (con link al producto elegido, si hay).
export async function notifyRequests(
  ids: string[],
  productId: string | null,
  byEmail: boolean,
): Promise<RequestActionState> {
  await requireAdmin();
  const parsed = idsSchema.safeParse(ids);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (productId !== null && !z.uuid().safeParse(productId).success) return { error: "Producto inválido." };

  let product: { name: string; slug: string } | null = null;
  if (productId) {
    [product] = await db
      .select({ name: products.name, slug: products.slug })
      .from(products)
      .where(eq(products.id, productId))
      .limit(1);
    if (!product) return { error: "Ese producto ya no existe. Recargá la página." };
  }

  const updated = await db
    .update(productRequests)
    .set({ status: "avisado", notifiedAt: new Date(), notifiedProductId: productId, notifiedByEmail: byEmail })
    .where(and(inArray(productRequests.id, parsed.data), eq(productRequests.status, "pendiente")))
    .returning();

  let emailFailed = 0;
  let noEmail = 0;
  if (byEmail) {
    for (const request of updated) {
      if (!request.customerEmail) {
        noEmail++;
        await db.update(productRequests).set({ notifiedByEmail: false }).where(eq(productRequests.id, request.id));
      } else if (!(await sendRequestAvailableEmail(request, product))) {
        emailFailed++;
        await db.update(productRequests).set({ notifiedByEmail: false }).where(eq(productRequests.id, request.id));
      }
    }
  }

  refresh();
  return { ok: true, emailFailed, noEmail };
}

// Descarta encargos pendientes. El cliente no se entera; el motivo es una nota interna.
export async function discardRequests(ids: string[], reason: string): Promise<RequestActionState> {
  await requireAdmin();
  const parsed = idsSchema.safeParse(ids);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const discardReason = reason.trim().slice(0, 300) || null;

  await db
    .update(productRequests)
    .set({ status: "descartado", discardedAt: new Date(), discardReason })
    .where(and(inArray(productRequests.id, parsed.data), eq(productRequests.status, "pendiente")));

  refresh();
  return { ok: true };
}

// Vuelve un encargo avisado o descartado a pendiente (por si fue un error).
export async function restoreRequest(id: string) {
  await requireAdmin();
  if (!z.uuid().safeParse(id).success) return;
  await db
    .update(productRequests)
    .set({
      status: "pendiente",
      notifiedAt: null,
      notifiedProductId: null,
      notifiedByEmail: false,
      discardedAt: null,
      discardReason: null,
    })
    .where(eq(productRequests.id, id));
  refresh();
}
