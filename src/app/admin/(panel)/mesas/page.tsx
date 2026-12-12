import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";

// La pantalla de mesas (grilla con cada mesa) llega en el paso 8b; por ahora, la
// configuración.
export default async function TablesPage() {
  await requireAdmin();
  redirect("/admin/mesas/configuracion");
}
