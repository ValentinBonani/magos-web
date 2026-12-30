import { and, count, eq, gte } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { analyticsEvents, events, orders, products, SECTION_LABELS, SECTIONS } from "@/db/schema";

// Analytics propia, lado del servidor: valida y guarda lo que avisa src/lib/track.ts.

// Tope por visita, para que nadie llene la tabla con una sola.
const MAX_EVENTS_PER_VISIT = 300;
// Un pedido se registra apenas se hace; uno viejo no cuenta de nuevo.
const RECENT_ORDER_MS = 15 * 60 * 1000;

const base = {
  visitId: z.uuid(),
  path: z.string().max(200),
  referrer: z.string().max(100).default(""),
  utmSource: z.string().max(60).default(""),
  campaign: z.string().max(60).default(""),
};

export const trackSchema = z.discriminatedUnion("kind", [
  z.object({ ...base, kind: z.literal("pagina") }),
  z.object({ ...base, kind: z.literal("carrito"), productId: z.uuid() }),
  z.object({ ...base, kind: z.literal("pedido"), token: z.string().min(10).max(100) }),
  z.object({
    ...base,
    kind: z.literal("busqueda"),
    query: z.string().trim().min(1).max(80),
    results: z.number().int().min(0).max(100_000),
  }),
  z.object({ ...base, kind: z.literal("encargo") }),
  z.object({ ...base, kind: z.literal("contacto"), detail: z.enum(["whatsapp", "instagram", "mapa", "email"]) }),
]);
export type TrackInput = z.infer<typeof trackSchema>;

// Páginas fijas de la tienda y cómo se llaman en el panel.
export const PAGE_LABELS: Record<string, string> = {
  "/": "Inicio",
  ...Object.fromEntries(SECTIONS.map((s) => [`/${s}`, SECTION_LABELS[s]])),
  "/buscar": "Buscador",
  "/carrito": "Carrito",
  "/checkout": "Checkout",
  "/contacto": "Contacto",
  "/encargar": "Encargos",
  "/eventos": "Eventos y mesas (calendario)",
  "/gift-card": "Gift cards",
  "/mi-pedido": "Mi pedido",
  "/nosotros": "Nosotros",
  "/pedido": "Seguimiento de un pedido",
  "/privacidad": "Privacidad",
  "/regalo": "Una gift card (link del regalo)",
};

// Solo páginas que existen (así no entran rutas inventadas ni el link de un pedido).
async function resolvePath(path: string) {
  if (Object.hasOwn(PAGE_LABELS, path)) return { path };
  const [, folder, slug, extra] = path.split("/");
  if (!slug || extra !== undefined) return null;
  if (folder === "producto") {
    const [product] = await db
      .select({ id: products.id, stock: products.stock })
      .from(products)
      .where(and(eq(products.slug, slug), eq(products.active, true)));
    return product ? { path, productId: product.id, soldOut: product.stock === 0 } : null;
  }
  if (folder === "eventos") {
    const [event] = await db.select({ id: events.id }).from(events).where(eq(events.slug, slug));
    return event ? { path, eventId: event.id } : null;
  }
  return null;
}

// "l.instagram.com" o utm_source=IG -> "instagram". Lo desconocido queda como vino.
export function sourceName(utmSource: string, referrer: string) {
  const raw = (utmSource || referrer).trim().toLowerCase().replace(/^www\./, "");
  if (!raw) return "directo";
  if (/instagram|^ig$/.test(raw)) return "instagram";
  if (/facebook|^fb$|^m\.me$/.test(raw)) return "facebook";
  if (/whatsapp|^wa\.me$|^wa$/.test(raw)) return "whatsapp";
  if (/(^|\.)google\./.test(raw) || raw === "google" || raw.endsWith("googlequicksearchbox")) return "google";
  return /^[a-z0-9._-]+$/.test(raw) ? raw : "otro";
}

// Alguien puede escribir su email o su teléfono en el buscador: eso no se guarda.
export function looksPersonal(text: string) {
  return text.includes("@") || text.replace(/\D/g, "").length >= 7;
}

export async function saveAnalyticsEvent(input: TrackInput, mobile: boolean) {
  const page = await resolvePath(input.path);
  if (!page) return;

  const extra: Partial<typeof analyticsEvents.$inferInsert> = {};
  if (input.kind === "carrito") {
    const [product] = await db.select({ id: products.id }).from(products).where(eq(products.id, input.productId));
    if (!product) return;
    extra.productId = product.id;
  } else if (input.kind === "pedido") {
    const [order] = await db
      .select({ total: orders.total, method: orders.paymentMethod })
      .from(orders)
      .where(and(eq(orders.token, input.token), gte(orders.createdAt, new Date(Date.now() - RECENT_ORDER_MS))));
    if (!order) return;
    extra.amount = order.total;
    extra.detail = order.method;
  } else if (input.kind === "busqueda") {
    if (looksPersonal(input.query)) return;
    extra.query = input.query.toLowerCase().replace(/\s+/g, " ");
    extra.results = input.results;
  } else if (input.kind === "contacto") {
    extra.detail = input.detail;
  }

  const [{ total }] = await db
    .select({ total: count() })
    .from(analyticsEvents)
    .where(eq(analyticsEvents.visitId, input.visitId));
  if (total >= MAX_EVENTS_PER_VISIT) return;

  await db.insert(analyticsEvents).values({
    ...page,
    ...extra,
    visitId: input.visitId,
    kind: input.kind,
    source: sourceName(input.utmSource, input.referrer),
    campaign: looksPersonal(input.campaign) ? null : input.campaign.trim().toLowerCase() || null,
    mobile,
  });
}
