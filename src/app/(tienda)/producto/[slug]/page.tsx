import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AddToCart } from "@/components/store/cart/add-to-cart";
import { buttonVariants } from "@/components/ui/button";
import { SECTION_LABELS } from "@/db/schema";
import { getProductBySlug } from "@/lib/catalog";
import { formatPrice } from "@/lib/format";
import { mercadoPagoEnabled } from "@/lib/mercadopago";
import { computeTotals } from "@/lib/order-rules";
import { getSettings } from "@/lib/settings";
import { productImageUrl } from "@/lib/storage";
import { whatsappUrl } from "@/lib/site";
import { Gallery } from "./gallery";

export async function generateMetadata({ params }: PageProps<"/producto/[slug]">): Promise<Metadata> {
  const product = await getProductBySlug((await params).slug);
  if (!product) return {};
  return {
    title: `${product.name} — Magos del Sur`,
    description: product.description.slice(0, 160),
    openGraph: product.images[0] ? { images: [productImageUrl(product.images[0])] } : undefined,
  };
}

function playersText(min: number | null, max: number | null) {
  if (min && max) return min === max ? `${min}` : `${min} a ${max}`;
  if (min) return `${min} o más`;
  if (max) return `Hasta ${max}`;
  return null;
}

function durationText(min: number | null, max: number | null) {
  if (min && max) return min === max ? `${min} min` : `${min} a ${max} min`;
  if (min) return `${min} min`;
  if (max) return `Hasta ${max} min`;
  return null;
}

export default async function ProductPage({ params }: PageProps<"/producto/[slug]">) {
  const product = await getProductBySlug((await params).slug);
  if (!product) notFound();

  const { transferDiscountPercent, cashDiscountPercent } = await getSettings();
  const transferPrice = computeTotals(product.price, transferDiscountPercent).total;
  const cashPrice = computeTotals(product.price, cashDiscountPercent).total;
  const soldOut = product.stock === 0;
  const players = playersText(product.minPlayers, product.maxPlayers);
  const duration = durationText(product.minDuration, product.maxDuration);
  const specs = [
    players && { label: "Jugadores", value: players },
    product.minAge && { label: "Edad", value: `${product.minAge}+ años` },
    duration && { label: "Duración", value: duration },
    product.publisher && { label: "Editorial", value: product.publisher },
  ].filter(Boolean) as { label: string; value: string }[];

  const sectionHref = `/${product.section}`;

  return (
    <div className="space-y-6">
      <nav className="text-sm text-muted-foreground" aria-label="Ubicación">
        <Link href={sectionHref} className="hover:text-foreground">
          {SECTION_LABELS[product.section]}
        </Link>
        {" / "}
        <Link href={`${sectionHref}?categoria=${product.categorySlug}`} className="hover:text-foreground">
          {product.categoryName}
        </Link>
      </nav>

      <div className="grid gap-8 md:grid-cols-2">
        <Gallery images={product.images} name={product.name} soldOut={soldOut} />

        <div className="space-y-5">
          <h1 className="text-2xl font-semibold sm:text-3xl">{product.name}</h1>
          <div className="space-y-3">
            {transferDiscountPercent > 0 ? (
              <p className="flex flex-wrap items-baseline gap-x-2">
                <span className="text-3xl font-bold text-primary">{formatPrice(transferPrice)}</span>
                <span className="text-sm text-muted-foreground">con transferencia</span>
                <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">
                  {transferDiscountPercent}% de descuento
                </span>
              </p>
            ) : (
              <p className="text-3xl font-bold text-primary">{formatPrice(product.price)}</p>
            )}
            {/* Efectivo y Mercado Pago, separados del precio principal. */}
            <div className="space-y-1">
              {cashDiscountPercent > 0 && (
                <p className="text-muted-foreground">
                  <span className="font-semibold text-green-700 dark:text-green-400">{formatPrice(cashPrice)}</span> en efectivo al retirar por el
                  local ({cashDiscountPercent}% de descuento)
                </p>
              )}
              {mercadoPagoEnabled() && (transferDiscountPercent > 0 || cashDiscountPercent > 0) && (
                <p className="text-muted-foreground">
                  <span className="font-semibold text-sky-600 dark:text-sky-400">{formatPrice(product.price)}</span> con débito o crédito a través de Mercado Pago
                </p>
              )}
            </div>
          </div>

          {soldOut ? (
            <p className="font-medium text-destructive">Agotado</p>
          ) : (
            <p className="font-medium text-green-700 dark:text-green-400">
              {product.stock === 1 ? "¡Última unidad!" : "Disponible"}
            </p>
          )}

          {soldOut ? (
            <>
              <Link
                href={`/encargar?producto=${product.slug}`}
                className={buttonVariants({ size: "lg", className: "w-full sm:w-auto" })}
              >
                Avisame cuando llegue
              </Link>
              <a
                href={whatsappUrl(`¡Hola! Quería saber si va a volver a entrar "${product.name}".`)}
                target="_blank"
                rel="noopener"
                className="block text-sm text-muted-foreground hover:text-foreground hover:underline"
              >
                O consultanos por WhatsApp
              </a>
            </>
          ) : (
            <>
              <AddToCart productId={product.id} stock={product.stock} />
              <a
                href={whatsappUrl(`¡Hola! Tengo una consulta sobre "${product.name}".`)}
                target="_blank"
                rel="noopener"
                className="inline-block text-sm text-muted-foreground hover:text-foreground hover:underline"
              >
                ¿Dudas? Consultanos por WhatsApp
              </a>
            </>
          )}

          {specs.length > 0 && (
            <dl className="grid grid-cols-3 gap-3 rounded-xl border p-4 text-sm">
              {specs.map((s) => (
                <div key={s.label}>
                  <dt className="text-muted-foreground">{s.label}</dt>
                  <dd className="font-medium">{s.value}</dd>
                </div>
              ))}
            </dl>
          )}

          <div className="space-y-2">
            <h2 className="font-semibold">Descripción</h2>
            <p className="whitespace-pre-line text-muted-foreground">{product.description}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
