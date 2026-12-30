"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { sendGiftCardEmail } from "@/lib/gift-card-emails";
import { getGiftCardDetail, GiftCardError, giftCardStatus, voidGiftCard } from "@/lib/gift-cards";

export type ActionResult = { error?: string; ok?: string };

const reasonSchema = z.string().trim().min(1, "Escribí el motivo.").max(300, "El motivo es muy largo.");
const emailSchema = z.string().trim().pipe(z.email("Email inválido."));

export async function voidCard(id: string, reason: string): Promise<ActionResult> {
  await requireAdmin();
  const parsed = z.object({ id: z.uuid(), reason: reasonSchema }).safeParse({ id, reason });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  try {
    await db.transaction((tx) => voidGiftCard(tx, parsed.data.id, parsed.data.reason));
  } catch (error) {
    if (error instanceof GiftCardError) return { error: error.message };
    throw error;
  }
  revalidatePath("/admin/gift-cards", "layout");
  return { ok: "Gift card anulada." };
}

export async function resendCard(id: string, email: string): Promise<ActionResult> {
  await requireAdmin();
  const parsed = z.object({ id: z.uuid(), email: emailSchema }).safeParse({ id, email });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const detail = await getGiftCardDetail(parsed.data.id);
  if (!detail) return { error: "La gift card no existe." };
  if (giftCardStatus(detail.card, detail.balance) !== "activa") return { error: "Solo se puede mandar una gift card con saldo." };
  const sent = await sendGiftCardEmail(detail.card, detail.balance, parsed.data.email);
  return sent ? { ok: `Enviada a ${parsed.data.email}.` } : { error: "No se pudo mandar el email. Probá de nuevo." };
}
