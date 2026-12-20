"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { productRequests, products } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { sendRequestAvailableEmail } from "@/lib/product-requests";

export type RequestActionState = { error?: string; ok?: boolean; emailFailed?: number };

const idsSchema = z.array(z.uuid()).min(1, "Elegí al menos un encargo.").max(200);

function refresh() {
  // El contador de pendientes está en la barra lateral de todo el panel.
  revalidatePath("/admin", "layout");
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
  if (byEmail) {
    for (const request of updated) {
      if (!(await sendRequestAvailableEmail(request, product))) {
        emailFailed++;
        await db.update(productRequests).set({ notifiedByEmail: false }).where(eq(productRequests.id, request.id));
      }
    }
  }

  refresh();
  return { ok: true, emailFailed };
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
