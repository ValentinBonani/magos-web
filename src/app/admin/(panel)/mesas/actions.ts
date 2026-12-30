"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { COUNTER_PAYMENT_METHODS } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { GiftCardError } from "@/lib/gift-cards";
import * as tables from "@/lib/table-sessions";

export type ActionResult = { error?: string };

const id = z.uuid();
const sessionName = z.string().trim().max(60, "El nombre es muy largo.");

function revalidate() {
  revalidatePath("/admin/mesas", "layout");
}

// Corre la acción y convierte los errores esperables en un mensaje para la pantalla.
async function run(fn: () => Promise<unknown>): Promise<ActionResult> {
  await requireAdmin();
  try {
    await fn();
  } catch (error) {
    if (error instanceof tables.TableError || error instanceof GiftCardError) return { error: error.message };
    if (error instanceof z.ZodError) return { error: error.issues[0].message };
    throw error;
  }
  revalidate();
  return {};
}

export async function startSession(input: {
  tableId: string;
  name: string;
  players: { turnTypeId: string; count: number }[];
}): Promise<ActionResult> {
  const result = await run(() =>
    tables.startSession(
      z
        .object({
          tableId: id,
          name: sessionName,
          players: z.array(z.object({ turnTypeId: id, count: z.number().int().min(0).max(30) })).max(20),
        })
        .parse(input),
    ),
  );
  return result;
}

export async function renameSession(sessionId: string, name: string) {
  return run(() => tables.renameSession(id.parse(sessionId), sessionName.parse(name)));
}

export async function addPlayer(sessionId: string, turnTypeId: string) {
  return run(() => tables.addPlayer(id.parse(sessionId), id.parse(turnTypeId)));
}

export async function changePlayerTurn(playerId: string, turnTypeId: string) {
  return run(() => tables.changePlayerTurn(id.parse(playerId), id.parse(turnTypeId)));
}

export async function removePlayer(playerId: string) {
  return run(() => tables.removePlayer(id.parse(playerId)));
}

export async function addItem(sessionId: string, consumableId: string) {
  return run(() => tables.addItem(id.parse(sessionId), id.parse(consumableId)));
}

export async function setItemQuantity(itemId: string, quantity: number) {
  return run(() => tables.setItemQuantity(id.parse(itemId), z.number().int().min(0).max(999).parse(quantity)));
}

export async function addPayment(sessionId: string, method: string, amount: number, giftCardCode = "") {
  return run(() =>
    tables.addPayment(
      id.parse(sessionId),
      z.enum(COUNTER_PAYMENT_METHODS, { error: "Elegí el medio de pago." }).parse(method),
      z.number({ error: "Ingresá el monto." }).int().min(1, "El monto tiene que ser mayor a 0.").parse(amount),
      z.string().trim().max(100).parse(giftCardCode),
    ),
  );
}

export async function removePayment(paymentId: string) {
  return run(() => tables.removePayment(id.parse(paymentId)));
}

export async function closeSession(sessionId: string): Promise<ActionResult> {
  const result = await run(() => tables.closeSession(id.parse(sessionId)));
  if (result.error) return result;
  redirect("/admin/mesas");
}

export async function voidSession(sessionId: string, reason: string, backTo: string): Promise<ActionResult> {
  const result = await run(() =>
    tables.voidSession(
      id.parse(sessionId),
      z.string().trim().min(1, "Contá brevemente por qué se anula.").max(200).parse(reason),
    ),
  );
  if (result.error) return result;
  redirect(backTo.startsWith("/admin/") ? backTo : "/admin/mesas");
}
