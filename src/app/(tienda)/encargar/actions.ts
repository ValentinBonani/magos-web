"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { createProductRequest, ProductRequestError } from "@/lib/product-requests";
import { verifyTurnstile } from "@/lib/turnstile";

type Field = "publisher" | "otherPublisher" | "productName" | "comment" | "name" | "email" | "phone";

export type RequestState = {
  error?: string;
  fieldErrors?: Partial<Record<Field, string>>;
  ok?: boolean;
};

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((v) => v || null);

const schema = z
  .object({
    // Id de la editorial, "otra" o vacío (sin editorial).
    publisher: z.union([z.uuid(), z.literal("otra"), z.literal("")]),
    otherPublisher: optionalText(100, "Máximo 100 caracteres."),
    productName: z.string().trim().min(2, "Contanos qué producto buscás.").max(200, "Máximo 200 caracteres."),
    comment: optionalText(500, "Máximo 500 caracteres."),
    productId: z.union([z.uuid(), z.literal("")]),
    name: z.string().trim().min(2, "Ingresá tu nombre.").max(100),
    email: z.email("Ingresá un email válido.").trim().toLowerCase().max(200),
    phone: z
      .string()
      .trim()
      .max(30)
      .refine((v) => v.replace(/\D/g, "").length >= 8, "Ingresá un teléfono válido."),
  })
  .refine((d) => d.publisher !== "otra" || d.otherPublisher, {
    path: ["otherPublisher"],
    message: "Escribí el nombre de la editorial (o elegí \"No sé\").",
  });

export async function submitRequest(_prev: RequestState, formData: FormData): Promise<RequestState> {
  // Campo trampa: invisible para las personas, los bots lo completan.
  if (formData.get("website")) return { ok: true };

  const parsed = schema.safeParse({
    publisher: formData.get("publisher") ?? "",
    otherPublisher: formData.get("otherPublisher") ?? "",
    productName: formData.get("productName") ?? "",
    comment: formData.get("comment") ?? "",
    productId: formData.get("productId") ?? "",
    name: formData.get("name") ?? "",
    email: formData.get("email") ?? "",
    phone: formData.get("phone") ?? "",
  });
  if (!parsed.success) {
    const fieldErrors: RequestState["fieldErrors"] = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as Field;
      fieldErrors[key] ??= issue.message;
    }
    return { error: "Revisá los datos marcados.", fieldErrors };
  }
  const d = parsed.data;

  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
  if (!(await verifyTurnstile(String(formData.get("turnstileToken") ?? "") || null, ip))) {
    return { error: "No pudimos verificar que no seas un robot. Probá de nuevo." };
  }

  try {
    await createProductRequest({
      publisherId: d.publisher && d.publisher !== "otra" ? d.publisher : null,
      otherPublisher: d.publisher === "otra" ? d.otherPublisher : null,
      productName: d.productName,
      comment: d.comment,
      productId: d.productId || null,
      customerName: d.name,
      customerEmail: d.email,
      customerPhone: d.phone,
      customerIp: ip,
    });
    return { ok: true };
  } catch (error) {
    if (error instanceof ProductRequestError) return { error: error.message };
    console.error("[encargos] Error guardando el encargo:", error);
    return { error: "No pudimos guardar el encargo. Probá de nuevo en un momento." };
  }
}
