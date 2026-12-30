import { timingSafeEqual } from "node:crypto";
import { revalidatePath } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { archiveOldAnalytics } from "@/lib/analytics-stats";
import { deliverScheduledGiftCards } from "@/lib/gift-card-emails";
import { deleteOldGiftCardAttempts } from "@/lib/gift-cards";
import { processLowStockReport } from "@/lib/low-stock";
import { processScheduledOrderTasks } from "@/lib/orders";

// Vencimientos y recordatorios de pedidos, el envío programado de gift cards, el aviso diario de stock bajo y el archivo del
// detalle viejo de visitas. La llama pg_cron (Supabase) cada 5 minutos
// con el header "Authorization: Bearer <CRON_SECRET>" (ver scripts/setup-cron.mjs).

function authorized(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization") ?? "";
  if (!secret) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const received = Buffer.from(header);
  return expected.length === received.length && timingSafeEqual(expected, received);
}

export async function POST(request: NextRequest) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const result = await processScheduledOrderTasks();
  // Los vencimientos devuelven stock: regenerar las páginas estáticas (inicio, etc.).
  if (result.expiredTransfers + result.expiredMp > 0) revalidatePath("/", "layout");
  let giftCardsSent = 0;
  try {
    giftCardsSent = await deliverScheduledGiftCards();
    await deleteOldGiftCardAttempts();
  } catch (error) {
    console.error("[gift cards] Falló la tarea de gift cards:", error);
  }
  const lowStockReportSent = await processLowStockReport();
  // Al final y sin cortar lo demás si falla: se reintenta en la próxima corrida.
  let archivedVisitRows = 0;
  try {
    archivedVisitRows = await archiveOldAnalytics();
  } catch (error) {
    console.error("[visitas] No se pudo archivar el detalle viejo:", error);
  }
  return NextResponse.json({ ...result, giftCardsSent, lowStockReportSent, archivedVisitRows });
}
