import { after, userAgent, type NextRequest } from "next/server";
import { saveAnalyticsEvent, trackSchema } from "@/lib/analytics";

// Recibe lo que registra la tienda (src/lib/track.ts). Responde siempre 204 enseguida y
// guarda después: el navegador no necesita saber si se guardó.

const MAX_BODY = 2000;
const BOTS = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|whatsapp|monitor|curl|wget|python/i;

function shouldRecord(request: NextRequest) {
  // Solo la web publicada: la app local y las de prueba usan la misma base. Para probar en
  // local: ANALYTICS_TEST=1.
  if (process.env.VERCEL_ENV !== "production" && process.env.ANALYTICS_TEST !== "1") return false;
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return false;
  const { isBot, ua } = userAgent(request);
  if (isBot || !ua || BOTS.test(ua)) return false;
  // Las únicas cuentas de la web son las de los admins: con sesión iniciada, no se cuenta.
  return !request.cookies.getAll().some((c) => /^sb-.*-auth-token/.test(c.name));
}

export async function POST(request: NextRequest) {
  const done = new Response(null, { status: 204 });
  if (!shouldRecord(request)) return done;

  const body = await request.text();
  if (body.length > MAX_BODY) return done;
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return done;
  }
  const parsed = trackSchema.safeParse(json);
  if (!parsed.success) return done;

  const device = userAgent(request).device.type;
  after(async () => {
    try {
      await saveAnalyticsEvent(parsed.data, device === "mobile" || device === "tablet");
    } catch (error) {
      console.error("[visitas] No se pudo guardar:", error);
    }
  });
  return done;
}
