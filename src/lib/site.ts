// Datos del local.
export const SITE = {
  name: "Magos del Sur",
  tagline: "Juegos de mesa, rol y TCG en Quilmes",
  // Número de WhatsApp en formato internacional, sin + ni espacios (Argentina: 549 + área + número).
  whatsapp: "5491177420866",
  whatsappDisplay: "11 7742-0866",
  instagram: "magosdelsur.quilmes",
  address: "Alvear 850, esquina 25 de Mayo",
  // Solo calle y número, para la búsqueda de Google Maps (la esquina puede confundirla).
  street: "Alvear 850",
  city: "Quilmes Centro, Buenos Aires",
  hours: [
    "Martes a jueves: 10 a 13 - 15 a 20hs",
    "Viernes y sábados: 10 a 13 - 15 a 21hs",
    "Domingos: apertura sujeta a eventos",
  ],
  // Cuenta para transferencias (datos reales, 2026-12-16). Banco vacío = no se muestra.
  bank: {
    alias: "magosdelsur",
    holder: "Sofia Bonani",
    bank: "",
  },
  // Casilla del local (Google Workspace): remitente de los emails, a donde llegan las
  // respuestas de los clientes y los avisos de pedidos nuevos y comprobantes.
  email: "contacto@magosdelsur.com.ar",
  notifyEmail: "contacto@magosdelsur.com.ar",
};

// Dominio principal (sin www redirige acá). Fijo para que los webhooks de Mercado Pago
// no pasen por una redirección.
const PRODUCTION_URL = "https://www.magosdelsur.com.ar";

// URL pública del sitio, para los links de los emails y de Mercado Pago.
export function siteUrl() {
  if (process.env.VERCEL_ENV === "production") return PRODUCTION_URL;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return "http://localhost:3005";
}

export function whatsappUrl(message?: string) {
  const base = `https://wa.me/${SITE.whatsapp}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}

export const instagramUrl = `https://instagram.com/${SITE.instagram}`;

const mapsQuery = encodeURIComponent(`${SITE.street}, Quilmes, Buenos Aires`);

export const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${mapsQuery}`;

// Mapa embebido de Google Maps (no necesita clave de API).
export const mapsEmbedUrl = `https://www.google.com/maps?q=${mapsQuery}&output=embed`;
