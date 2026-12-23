import { and, eq, gte, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { productRequests, publishers, type ProductRequest } from "@/db/schema";
import { emailKey, isBlocked, phoneKey } from "@/lib/contacts";
import { escapeHtml, sendEmail } from "@/lib/email";
import { button, layout, p } from "@/lib/order-emails";
import { SITE, siteUrl, whatsappUrl } from "@/lib/site";

// Encargos: productos que piden los clientes y no tenemos.

export class ProductRequestError extends Error {}

// Límites anti-spam en 24 horas.
const MAX_PER_CONTACT = 5;
const MAX_PER_IP = 10;

// Para agrupar textos escritos de distintas formas ("Wingspan", " wingspan ", "Wíngspan").
export function groupKey(text: string) {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

// "¡Hola Juan!" o "¡Hola!" (los encargos cargados en el panel pueden no tener nombre).
function hello(name: string) {
  return name.trim() ? `¡Hola ${escapeHtml(name.trim())}!` : "¡Hola!";
}

// fromAdmin: cargado desde el panel (por ejemplo, alguien que lo pidió en el local). Ahí
// el contacto es opcional (vacío = no se cargó) y no se aplican los límites anti-spam;
// el email de confirmación se manda solo si se cargó un email.
export async function createProductRequest(
  input: {
    // Editorial de la lista, o el texto de "Otra" (las dos vacías = sin editorial).
    publisherId: string | null;
    otherPublisher: string | null;
    productName: string;
    comment: string | null;
    productId: string | null;
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    customerIp: string | null;
  },
  { fromAdmin = false }: { fromAdmin?: boolean } = {},
) {
  if (!fromAdmin) await checkWebLimits(input);
  const { publisherId, publisherName } = await resolvePublisher(input.publisherId, input.otherPublisher);

  const [request] = await db
    .insert(productRequests)
    .values({
      publisherId,
      publisherName,
      productName: input.productName,
      comment: input.comment,
      productId: input.productId,
      customerName: input.customerName,
      customerEmail: input.customerEmail ? emailKey(input.customerEmail) : "",
      customerPhone: input.customerPhone,
      customerIp: input.customerIp,
    })
    .returning();

  if (request.customerEmail) await sendRequestReceivedEmail(request);
  return request;
}

// Encargos desde la web: contactos bloqueados y límite por contacto y por IP.
async function checkWebLimits(input: { customerEmail: string; customerPhone: string; customerIp: string | null }) {
  if (await isBlocked(input.customerEmail, input.customerPhone)) {
    throw new ProductRequestError("No pudimos tomar tu encargo por la web. Escribinos por WhatsApp y lo resolvemos.");
  }

  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const recent = await db
    .select({
      customerEmail: productRequests.customerEmail,
      customerPhone: productRequests.customerPhone,
      customerIp: productRequests.customerIp,
    })
    .from(productRequests)
    .where(
      and(
        gte(productRequests.createdAt, since),
        or(
          eq(productRequests.customerEmail, emailKey(input.customerEmail)),
          sql`right(regexp_replace(${productRequests.customerPhone}, '\\D', '', 'g'), 8) = ${phoneKey(input.customerPhone)}`,
          input.customerIp ? eq(productRequests.customerIp, input.customerIp) : undefined,
        ),
      ),
    );
  const sameContact = recent.filter(
    (r) => emailKey(r.customerEmail) === emailKey(input.customerEmail) || phoneKey(r.customerPhone) === phoneKey(input.customerPhone),
  );
  const sameIp = input.customerIp ? recent.filter((r) => r.customerIp === input.customerIp) : [];
  if (sameContact.length >= MAX_PER_CONTACT || sameIp.length >= MAX_PER_IP) {
    throw new ProductRequestError("Ya recibimos varios encargos tuyos hoy. Si necesitás algo más, escribinos por WhatsApp.");
  }
}

// Editorial: la de la lista; si escribió en "Otra" una que ya está en la lista, se
// vincula igual (así se agrupa con las demás).
async function resolvePublisher(listId: string | null, otherText: string | null) {
  let publisherId: string | null = null;
  let publisherName: string | null = null;
  const other = otherText?.trim() || null;
  if (listId || other) {
    const [found] = await db
      .select({ id: publishers.id, name: publishers.name })
      .from(publishers)
      .where(
        listId
          ? eq(publishers.id, listId)
          : eq(sql`lower(${publishers.name})`, other!.toLowerCase()),
      )
      .limit(1);
    if (found) {
      publisherId = found.id;
      publisherName = found.name;
    } else {
      publisherName = other;
    }
  }
  return { publisherId, publisherName };
}

// ---------- Emails al cliente ----------

async function sendRequestReceivedEmail(r: ProductRequest) {
  const body =
    p(`${hello(r.customerName)} Recibimos tu encargo de <b>${escapeHtml(r.productName)}</b>${r.publisherName ? ` (${escapeHtml(r.publisherName)})` : ""}.`) +
    p("Vamos a intentar conseguirlo. Si lo traemos, te avisamos por este email o por WhatsApp.") +
    p(`Cualquier consulta, escribinos por <a href="${whatsappUrl()}">WhatsApp</a>.`);
  await sendEmail({
    to: r.customerEmail,
    subject: `Recibimos tu encargo: ${r.productName}`,
    html: layout("Recibimos tu encargo", body),
  });
}

function productUrl(slug: string) {
  return `${siteUrl()}/producto/${slug}`;
}

export async function sendRequestAvailableEmail(r: ProductRequest, product: { name: string; slug: string } | null) {
  const name = product?.name ?? r.productName;
  const body =
    p(`${hello(r.customerName)} Te escribimos porque ya tenemos <b>${escapeHtml(name)}</b>, que nos habías encargado.`) +
    (product
      ? button(productUrl(product.slug), "Ver el producto") + p("Podés comprarlo en la web o pasar a buscarlo por el local.")
      : p(`Pasá por el local (<b>${escapeHtml(SITE.address)}</b>) o escribinos por <a href="${whatsappUrl()}">WhatsApp</a> para que te lo guardemos.`));
  return sendEmail({
    to: r.customerEmail,
    subject: `¡Ya tenemos ${name}!`,
    html: layout("¡Llegó tu encargo!", body),
  });
}
