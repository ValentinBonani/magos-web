"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { EXPENSE_CATEGORIES, FUND_MOVEMENT_KINDS } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import * as funds from "@/lib/funds";
import { argentinaToday, isDay } from "@/lib/stats";

export type FundsState = { error?: string; ok?: boolean };

// "15.000" o "$ 15000" -> 15000. Vacío -> undefined.
const toInt = (v: unknown) => {
  const s = String(v ?? "").replace(/\D/g, "");
  return s === "" ? undefined : Number(s);
};

const money = z.preprocess(
  toInt,
  z.number({ error: "Falta el monto." }).int().min(0).max(100_000_000, "Monto demasiado alto."),
);

const optionalUuid = z.preprocess((v) => (v === "" || v == null ? null : v), z.uuid("Cuenta inválida.").nullable());

async function run(fn: () => Promise<unknown>): Promise<FundsState> {
  await requireAdmin();
  try {
    await fn();
  } catch (error) {
    if (error instanceof funds.FundsError) return { error: error.message };
    if (error instanceof z.ZodError) return { error: error.issues[0].message };
    throw error;
  }
  revalidatePath("/admin", "layout");
  return { ok: true };
}

// Fecha del formulario: hoy = ahora; otro día = mediodía de ese día (hora de Argentina).
function occurredAt(value: unknown, now: Date) {
  const today = argentinaToday(now);
  const day = isDay(value) ? value : today;
  if (day > today) throw new funds.FundsError("La fecha no puede ser futura.");
  return day === today ? now : new Date(`${day}T12:00:00-03:00`);
}

export async function addFundMovement(_prev: FundsState, formData: FormData): Promise<FundsState> {
  return run(() => {
    const now = new Date();
    const kind = z.enum(FUND_MOVEMENT_KINDS, { error: "Elegí el tipo de movimiento." }).parse(formData.get("kind"));
    const amount = money.parse(formData.get("amount"));
    const sign = kind === "ajuste" && formData.get("sign") === "-" ? -1 : 1;
    const description = z.string().trim().max(200, "La descripción es muy larga.").parse(formData.get("description") ?? "");
    if (kind === "ajuste" && !description) throw new funds.FundsError("Contá el motivo del ajuste.");
    if (kind === "gasto" && !description) throw new funds.FundsError("Contá en qué se gastó.");
    return funds.addFundMovement(
      {
        kind,
        accountId: z.uuid("Elegí la cuenta.").parse(formData.get("accountId")),
        toAccountId: kind === "traspaso" ? optionalUuid.parse(formData.get("toAccountId")) : null,
        amount: amount * sign,
        category:
          kind === "gasto"
            ? z.enum(EXPENSE_CATEGORIES, { error: "Elegí la categoría del gasto." }).parse(formData.get("category"))
            : null,
        description,
        occurredAt: occurredAt(formData.get("date"), now),
      },
      now,
    );
  });
}

export async function deleteFundMovement(id: string): Promise<FundsState> {
  return run(() => funds.deleteFundMovement(z.uuid().parse(id)));
}

export async function setOpeningBalance(accountId: string, _prev: FundsState, formData: FormData): Promise<FundsState> {
  return run(() => {
    const sign = formData.get("sign") === "-" ? -1 : 1;
    return funds.setOpeningBalance(z.uuid().parse(accountId), money.parse(formData.get("balance")) * sign);
  });
}
