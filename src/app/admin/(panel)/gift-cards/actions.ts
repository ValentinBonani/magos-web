"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { markGiftCardSent, sendGiftCardEmail } from "@/lib/gift-card-emails";
import { findGiftCardByCode, getGiftCardDetail, GiftCardError, giftCardStatus, retireGiftCard, voidGiftCard } from "@/lib/gift-cards";

export type ActionResult = { error?: string; ok?: string };

const reasonSchema = z.string().trim().min(1, "Escribí el motivo.").max(300, "El motivo es muy largo.");
const emailSchema = z.string().trim().pipe(z.email("Email inválido."));

export async function voidCard(id: string, reason: string): Promise<ActionResult> {
  await requireAdmin();
  const parsed = z.object({ id: z.uuid(), reason: reasonSchema }).safeParse({ id, reason });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const detail = await getGiftCardDetail(parsed.data.id);
  // La venta y la gift card se anulan juntas, para que no quede cobrada una sola de las dos.
  if (detail?.card.orderId) return { error: `Para anularla, anulá la venta #${detail.orderNumber}.` };
  try {
    await db.transaction((tx) => voidGiftCard(tx, parsed.data.id, parsed.data.reason));
  } catch (error) {
    if (error instanceof GiftCardError) return { error: error.message };
    throw error;
  }
  revalidatePath("/admin/gift-cards", "layout");
  return { ok: "Gift card anulada." };
}

// Dar de baja una gift card ya usada en parte: se descarta el saldo que le queda.
export async function retireCard(id: string, balance: number, reason: string): Promise<ActionResult> {
  await requireAdmin();
  const parsed = z.object({ id: z.uuid(), balance: z.number().int(), reason: reasonSchema }).safeParse({ id, balance, reason });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  try {
    await db.transaction((tx) => retireGiftCard(tx, parsed.data.id, parsed.data.balance, parsed.data.reason));
  } catch (error) {
    if (error instanceof GiftCardError) return { error: error.message };
    throw error;
  }
  revalidatePath("/admin/gift-cards", "layout");
  return { ok: "Gift card dada de baja." };
}

export type GiftCardCheck = { error?: string; balance?: number };

// Saldo de una gift card por su código, antes de cobrar con ella.
export async function checkGiftCard(code: string): Promise<GiftCardCheck> {
  await requireAdmin();
  const parsed = z.string().max(100).safeParse(code);
  const found = parsed.success ? await findGiftCardByCode(parsed.data) : null;
  if (!found) return { error: "No encontramos una gift card con ese código." };
  if (found.card.voidedAt) return { error: "Esa gift card está anulada." };
  if (found.balance <= 0) return { error: "La gift card ya no tiene saldo." };
  return { balance: found.balance };
}

export async function resendCard(id: string, email: string): Promise<ActionResult> {
  await requireAdmin();
  const parsed = z.object({ id: z.uuid(), email: emailSchema }).safeParse({ id, email });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const detail = await getGiftCardDetail(parsed.data.id);
  if (!detail) return { error: "La gift card no existe." };
  if (giftCardStatus(detail.card, detail.balance) !== "activa") return { error: "Solo se puede mandar una gift card con saldo." };
  const sent = await sendGiftCardEmail(detail.card, detail.balance, parsed.data.email);
  // Ya la tiene: que no le llegue de nuevo en la fecha programada.
  if (sent && parsed.data.email.toLowerCase() === detail.card.recipientEmail.toLowerCase()) {
    await markGiftCardSent(detail.card.id);
    revalidatePath("/admin/gift-cards", "layout");
  }
  return sent ? { ok: `Enviada a ${parsed.data.email}.` } : { error: "No se pudo mandar el email. Probá de nuevo." };
}
