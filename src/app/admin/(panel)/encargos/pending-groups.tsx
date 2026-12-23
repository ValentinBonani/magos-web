"use client";

import { MessageCircle } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requestWhatsappUrl } from "@/lib/request-whatsapp";
import { discardRequests, notifyRequests, type RequestActionState } from "./actions";

export type RequestItem = {
  id: string;
  productName: string;
  comment: string | null;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  createdAt: string;
  // Producto agotado desde el que encargó.
  origin: { id: string; name: string; slug: string } | null;
};

export type PublisherGroup = {
  key: string;
  label: string;
  // Editorial escrita por el cliente en "Otra" (no está en la lista).
  isOther: boolean;
  total: number;
  products: { key: string; label: string; requests: RequestItem[] }[];
};

type CatalogProduct = { id: string; name: string; slug: string; stock: number; active: boolean };

export function PendingGroups({
  groups,
  catalog,
  baseUrl,
}: {
  groups: PublisherGroup[];
  catalog: CatalogProduct[];
  baseUrl: string;
}) {
  return (
    <div className="space-y-6">
      {groups.map((g) => (
        <section key={g.key} className="space-y-2">
          <h2 className="flex flex-wrap items-baseline gap-2 text-lg font-semibold">
            {g.label}
            {g.isOther && <span className="text-xs font-normal text-muted-foreground">(no está en la lista de editoriales)</span>}
            <span className="text-sm font-normal text-muted-foreground">
              · {g.total === 1 ? "1 encargo" : `${g.total} encargos`}
            </span>
          </h2>
          <div className="divide-y rounded-lg border">
            {g.products.map((p) => (
              // La clave incluye los encargos: si se avisa a una parte, se reinicia con los que quedan.
              <ProductGroup key={`${p.key}:${p.requests.map((r) => r.id).join()}`}label={p.label} requests={p.requests} catalog={catalog} baseUrl={baseUrl} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function ProductGroup({
  label,
  requests,
  catalog,
  baseUrl,
}: {
  label: string;
  requests: RequestItem[];
  catalog: CatalogProduct[];
  baseUrl: string;
}) {
  const [selected, setSelected] = useState<string[]>(() => requests.map((r) => r.id));
  const [mode, setMode] = useState<"notify" | "discard" | null>(null);
  const chosen = requests.filter((r) => selected.includes(r.id));
  const count = requests.length;

  function toggle(id: string) {
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  }

  return (
    <div className="space-y-3 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="flex-1 font-medium">
          {label}{" "}
          <span className="text-sm font-normal text-muted-foreground">
            — {count === 1 ? "1 persona" : `${count} personas`}
          </span>
        </p>
        <Button size="sm" variant={mode === "notify" ? "secondary" : "default"} onClick={() => setMode(mode === "notify" ? null : "notify")} disabled={chosen.length === 0}>
          Ya lo tenemos
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setMode(mode === "discard" ? null : "discard")} disabled={chosen.length === 0}>
          Descartar
        </Button>
      </div>

      <ul className="space-y-1 text-sm">
        {requests.map((r) => (
          <li key={r.id} className="flex gap-2">
            {count > 1 && (
              <input
                type="checkbox"
                checked={selected.includes(r.id)}
                onChange={() => toggle(r.id)}
                className="mt-1 accent-primary"
                aria-label={`Elegir el encargo de ${r.customerName || "sin nombre"}`}
              />
            )}
            <div className="min-w-0 flex-1">
              <p>
                <span className="font-medium">{r.customerName || "Sin nombre"}</span>{" "}
                <span className="text-muted-foreground">
                  · {[r.customerEmail, r.customerPhone].filter(Boolean).join(" · ") || "sin contacto"} · {r.createdAt}
                </span>
              </p>
              {r.productName.trim() !== label.trim() && <p className="text-muted-foreground">Escribió: “{r.productName}”</p>}
              {r.origin && <p className="text-muted-foreground">Desde el producto agotado: {r.origin.name}</p>}
              {r.comment && <p className="whitespace-pre-line text-muted-foreground">Comentario: {r.comment}</p>}
            </div>
          </li>
        ))}
      </ul>

      {mode === "notify" && (
        <NotifyPanel
          key={chosen.map((r) => r.id).join()}
          requests={chosen}
          catalog={catalog}
          baseUrl={baseUrl}
          onCancel={() => setMode(null)}
        />
      )}
      {mode === "discard" && <DiscardPanel requests={chosen} onCancel={() => setMode(null)} />}
    </div>
  );
}

// Sin acentos ni mayúsculas, para buscar "catan" y encontrar "Catán".
function normalize(text: string) {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

function NotifyPanel({
  requests,
  catalog,
  baseUrl,
  onCancel,
}: {
  requests: RequestItem[];
  catalog: CatalogProduct[];
  baseUrl: string;
  onCancel: () => void;
}) {
  // Si encargaron desde un producto agotado, se propone ese.
  const [product, setProduct] = useState<CatalogProduct | null>(() => {
    const originId = requests.find((r) => r.origin)?.origin?.id;
    return catalog.find((p) => p.id === originId) ?? null;
  });
  const [query, setQuery] = useState("");
  const [byEmail, setByEmail] = useState(true);
  const [result, setResult] = useState<RequestActionState>({});
  const [pending, startTransition] = useTransition();

  const words = normalize(query).split(/\s+/).filter(Boolean);
  const matches =
    words.length === 0 ? [] : catalog.filter((p) => words.every((w) => normalize(p.name).includes(w))).slice(0, 8);
  const linkProduct = product ? { name: product.name, slug: product.slug } : null;

  function confirm() {
    startTransition(async () => {
      setResult(await notifyRequests(requests.map((r) => r.id), product?.id ?? null, byEmail));
    });
  }

  return (
    <div className="space-y-3 rounded-lg bg-muted/50 p-3 text-sm">
      <div className="space-y-1">
        <p className="font-medium">Producto del catálogo (opcional, para mandarle el link)</p>
        {product ? (
          <p className="flex flex-wrap items-center gap-2">
            <span>
              {product.name}{" "}
              <span className="text-muted-foreground">
                ({product.active ? `stock: ${product.stock}` : "oculto en la tienda"})
              </span>
            </span>
            <Button size="xs" variant="outline" onClick={() => setProduct(null)}>
              Cambiar
            </Button>
          </p>
        ) : (
          <div className="relative max-w-md">
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar en el catálogo…" />
            {matches.length > 0 && (
              <ul className="absolute z-10 mt-1 w-full overflow-hidden rounded-lg border bg-background shadow-md">
                {matches.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setProduct(p);
                        setQuery("");
                      }}
                      className="flex w-full justify-between gap-2 px-3 py-2 text-left hover:bg-muted"
                    >
                      <span>{p.name}</span>
                      <span className="shrink-0 text-muted-foreground">{p.active ? `stock: ${p.stock}` : "oculto"}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      <div className="space-y-1">
        <p className="font-medium">Avisar por WhatsApp</p>
        {!requests.some((r) => r.customerPhone) && <p className="text-muted-foreground">No dejaron teléfono.</p>}
        <ul className="flex flex-wrap gap-2">
          {requests.filter((r) => r.customerPhone).map((r) => (
            <li key={r.id}>
              <a
                href={requestWhatsappUrl(r, linkProduct, baseUrl)}
                target="_blank"
                rel="noopener"
                className="inline-flex items-center gap-1 rounded-lg border bg-background px-2 py-1 hover:bg-muted"
              >
                <MessageCircle className="size-3.5" aria-hidden="true" />
                {r.customerName || r.customerPhone}
              </a>
            </li>
          ))}
        </ul>
      </div>

      <label className="flex items-center gap-2">
        <input type="checkbox" checked={byEmail} onChange={(e) => setByEmail(e.target.checked)} className="accent-primary" />
        Mandar también el email de aviso
      </label>

      {result.error && <p className="text-destructive">{result.error}</p>}
      {result.ok && result.emailFailed ? (
        <p className="text-destructive">No se pudo mandar el email a {result.emailFailed}. Avisales por WhatsApp.</p>
      ) : null}
      {result.ok && result.noEmail ? (
        <p className="text-amber-700 dark:text-amber-400">
          {result.noEmail === 1 ? "Uno no tiene email cargado" : `${result.noEmail} no tienen email cargado`}: avisales por
          WhatsApp o en el local.
        </p>
      ) : null}

      <div className="flex gap-2">
        <Button size="sm" onClick={confirm} disabled={pending}>
          {pending
            ? "Guardando…"
            : `Marcar como avisado${requests.length > 1 ? `s (${requests.length})` : ""}${byEmail ? " y mandar email" : ""}`}
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancel} disabled={pending}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}

function DiscardPanel({ requests, onCancel }: { requests: RequestItem[]; onCancel: () => void }) {
  const [reason, setReason] = useState("");
  const [result, setResult] = useState<RequestActionState>({});
  const [pending, startTransition] = useTransition();

  function confirm() {
    startTransition(async () => {
      setResult(await discardRequests(requests.map((r) => r.id), reason));
    });
  }

  return (
    <div className="space-y-3 rounded-lg bg-muted/50 p-3 text-sm">
      <p>
        {requests.length === 1 ? "Se descarta el encargo" : `Se descartan ${requests.length} encargos`}. Al cliente no le
        llega nada.
      </p>
      <Input
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="Motivo (opcional, solo lo ven ustedes)"
        maxLength={300}
        className="max-w-md"
      />
      {result.error && <p className="text-destructive">{result.error}</p>}
      <div className="flex gap-2">
        <Button size="sm" variant="destructive" onClick={confirm} disabled={pending}>
          {pending ? "Descartando…" : "Descartar"}
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancel} disabled={pending}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}
