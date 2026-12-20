import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

// Invitación a dejar un encargo (búsqueda sin resultados, final de cada sección).
export function RequestCta({ query, className }: { query?: string; className?: string }) {
  const href = query ? `/encargar?q=${encodeURIComponent(query)}` : "/encargar";
  return (
    <div className={`flex flex-col items-center gap-3 rounded-xl border border-dashed p-6 text-center ${className ?? ""}`}>
      <p className="font-medium">¿No encontrás lo que buscás?</p>
      <p className="text-sm text-muted-foreground">Encargalo y te avisamos cuando lo tengamos.</p>
      <Link href={href} className={buttonVariants()}>
        Encargar un producto
      </Link>
    </div>
  );
}
