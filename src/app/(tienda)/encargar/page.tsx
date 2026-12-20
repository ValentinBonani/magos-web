import { asc } from "drizzle-orm";
import type { Metadata } from "next";
import { db } from "@/db";
import { publishers } from "@/db/schema";
import { getProductBySlug } from "@/lib/catalog";
import { turnstileSiteKey } from "@/lib/turnstile";
import { RequestForm } from "./request-form";

export const metadata: Metadata = {
  title: "Encargos — Magos del Sur",
  description: "¿Buscás un juego que no tenemos? Encargalo y te avisamos cuando lo consigamos.",
};

// ?producto=<slug>: desde un producto agotado ("Avisame cuando llegue").
// ?q=<texto>: desde una búsqueda sin resultados.
export default async function RequestPage({ searchParams }: PageProps<"/encargar">) {
  const sp = await searchParams;
  const slug = typeof sp.producto === "string" ? sp.producto : null;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 200) : "";

  const [publisherList, product] = await Promise.all([
    db.select({ id: publishers.id, name: publishers.name }).from(publishers).orderBy(asc(publishers.name)),
    slug ? getProductBySlug(slug) : null,
  ]);

  const productPublisher = product?.publisher?.toLowerCase();
  const initial = {
    productId: product?.id ?? null,
    productName: product?.name ?? q,
    publisher: publisherList.find((p) => p.name.toLowerCase() === productPublisher)?.id ?? "",
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="space-y-2">
        <h1 className="text-3xl font-semibold">Encargos</h1>
        <p className="text-muted-foreground">
          {product
            ? "Este producto está agotado. Dejanos tus datos y te avisamos cuando vuelva a entrar."
            : "¿Buscás un juego que no tenemos? Contanos cuál y vamos a intentar conseguirlo. Te avisamos cuando lo tengamos."}
        </p>
      </div>
      <RequestForm publishers={publisherList} turnstileSiteKey={turnstileSiteKey()} initial={initial} />
    </div>
  );
}
