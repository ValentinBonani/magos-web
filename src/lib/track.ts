// Analytics propia, lado del navegador: avisa a /api/visitas lo que pasa en la tienda.
// Nunca frena ni rompe la página: si algo falla, se ignora.

type TrackEvent =
  | { kind: "pagina" }
  | { kind: "carrito"; productId: string }
  // El servidor busca el pedido por el token y guarda solo el total y el medio de pago.
  | { kind: "pedido"; token: string }
  | { kind: "busqueda"; query: string; results: number }
  | { kind: "encargo" }
  | { kind: "contacto"; detail: "whatsapp" | "instagram" | "mapa" | "email" };

type Visit = { id: string; lastSeen: number; referrer: string; utmSource: string; campaign: string };

const STORAGE_KEY = "magos-visita";
// Con más de media hora sin actividad en la pestaña, cuenta como otra visita.
const VISIT_TIMEOUT_MS = 30 * 60 * 1000;

// Host de donde vino, sin la ruta. Vacío si entró directo o desde la misma web.
function referrerHost() {
  try {
    const host = new URL(document.referrer).hostname;
    return host === location.hostname ? "" : host;
  } catch {
    return "";
  }
}

// Vive en sessionStorage: se pierde al cerrar la pestaña.
function currentVisit(): Visit {
  let saved: Visit | null = null;
  try {
    saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "null");
  } catch {}
  const params = new URLSearchParams(location.search);
  const now = Date.now();
  const visit: Visit =
    saved && now - saved.lastSeen < VISIT_TIMEOUT_MS
      ? { ...saved, lastSeen: now }
      : {
          id: crypto.randomUUID(),
          lastSeen: now,
          referrer: saved?.referrer ?? referrerHost(),
          utmSource: saved?.utmSource ?? params.get("utm_source") ?? "",
          campaign: saved?.campaign ?? params.get("utm_campaign") ?? "",
        };
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(visit));
  return visit;
}

// Los links de un pedido y de una gift card son privados: solo se avisa que se vio "uno".
function safePath() {
  if (location.pathname.startsWith("/pedido/")) return "/pedido";
  if (location.pathname.startsWith("/regalo/")) return "/regalo";
  return location.pathname;
}

export function track(event: TrackEvent) {
  try {
    const { id, referrer, utmSource, campaign } = currentVisit();
    const body = JSON.stringify({
      ...event,
      visitId: id,
      path: safePath(),
      referrer: referrer.slice(0, 100),
      utmSource: utmSource.slice(0, 60),
      campaign: campaign.slice(0, 60),
    });
    // sendBeacon llega aunque la persona esté saliendo de la página.
    if (!navigator.sendBeacon?.("/api/visitas", body)) {
      void fetch("/api/visitas", { method: "POST", body, keepalive: true }).catch(() => {});
    }
  } catch {}
}
