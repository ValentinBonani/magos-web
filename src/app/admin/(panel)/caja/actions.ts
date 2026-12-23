"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { CASH_MOVEMENT_KINDS } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import * as cash from "@/lib/cash";

export type CashState = { error?: string; ok?: boolean };

// "15.000" o "$ 15000" -> 15000. Vacío -> undefined.
const toInt = (v: unknown) => {
  const s = String(v ?? "").replace(/\D/g, "");
  return s === "" ? undefined : Number(s);
};

const money = (label: string, min: number) =>
  z.preprocess(
    toInt,
    z
      .number({ error: `Falta ${label}.` })
      .int()
      .min(min, min > 0 ? `${label[0].toUpperCase()}${label.slice(1)} tiene que ser mayor a 0.` : "No puede ser negativo.")
      .max(100_000_000, "Monto demasiado alto."),
  );

const note = z.string().trim().max(300, "La nota es muy larga.");

// Cuenta elegida en un <select>: vacío = nadie.
const optionalAccount = z.preprocess((v) => (v === "" || v == null ? null : v), z.uuid("Cuenta inválida.").nullable());

async function run(fn: () => Promise<unknown>): Promise<CashState> {
  await requireAdmin();
  try {
    await fn();
  } catch (error) {
    if (error instanceof cash.CashError) return { error: error.message };
    if (error instanceof z.ZodError) return { error: error.issues[0].message };
    throw error;
  }
  revalidatePath("/admin", "layout");
  return { ok: true };
}

export async function openShift(_prev: CashState, formData: FormData): Promise<CashState> {
  return run(() =>
    cash.openShift(money("el efectivo inicial", 0).parse(formData.get("amount")), note.parse(formData.get("note") ?? "")),
  );
}

export async function addMovement(shiftId: string, _prev: CashState, formData: FormData): Promise<CashState> {
  return run(() =>
    cash.addMovement(
      z.uuid().parse(shiftId),
      z.enum(CASH_MOVEMENT_KINDS, { error: "Elegí si es ingreso o retiro." }).parse(formData.get("kind")),
      money("el monto", 1).parse(formData.get("amount")),
      z.string().trim().min(1, "Contá el motivo (ej.: pago a proveedor).").max(200).parse(formData.get("reason")),
      optionalAccount.parse(formData.get("accountId")),
    ),
  );
}

export async function deleteMovement(movementId: string): Promise<CashState> {
  return run(() => cash.deleteMovement(z.uuid().parse(movementId)));
}

export async function closeShift(shiftId: string, _prev: CashState, formData: FormData): Promise<CashState> {
  const id = z.uuid().safeParse(shiftId);
  if (!id.success) return { error: "Turno inválido." };
  const result = await run(() => {
    const takenAccountId = optionalAccount.parse(formData.get("takenAccountId"));
    const takenAmount = toInt(formData.get("takenAmount"));
    if (takenAmount && !takenAccountId) throw new cash.CashError("Elegí quién se lleva la plata.");
    return cash.closeShift(
      id.data,
      money("lo contado", 0).parse(formData.get("counted")),
      note.parse(formData.get("note") ?? ""),
      takenAccountId && takenAmount ? { amount: takenAmount, accountId: takenAccountId } : null,
    );
  });
  if (result.error) return result;
  redirect(`/admin/caja/${id.data}`);
}
