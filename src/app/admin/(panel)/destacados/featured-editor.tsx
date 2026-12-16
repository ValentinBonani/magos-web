"use client";

import Image from "next/image";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatPrice } from "@/lib/format";
import { productImageUrl } from "@/lib/storage";
import { saveFeatured, type FeaturedState } from "./actions";

type Product = { id: string; name: string; price: number; stock: number; active: boolean; image: string | null };

// Sin acentos ni mayúsculas, para buscar "catan" y encontrar "Catán".
function normalize(text: string) {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

const MAX_RESULTS = 8;

export function FeaturedEditor({ catalog, initial, max }: { catalog: Product[]; initial: string[]; max: number }) {
  const byId = new Map(catalog.map((p) => [p.id, p]));
  const [ids, setIds] = useState(() => initial.filter((id) => byId.has(id)));
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<FeaturedState>({});
  const [pending, startTransition] = useTransition();
  const dirty = ids.join() !== initial.join();

  const words = normalize(query).split(/\s+/).filter(Boolean);
  const matches =
    words.length === 0
      ? []
      : catalog
          .filter((p) => !ids.includes(p.id) && words.every((w) => normalize(p.name).includes(w)))
          .slice(0, MAX_RESULTS);

  function change(next: string[]) {
    setResult({});
    setIds(next);
  }

  function move(index: number, delta: number) {
    const next = [...ids];
    const [item] = next.splice(index, 1);
    next.splice(index + delta, 0, item);
    change(next);
  }

  function save() {
    startTransition(async () => setResult(await saveFeatured(ids)));
  }

  return (
    <div className="space-y-4">
      <ol className="divide-y rounded-lg border">
        {ids.length === 0 && (
          <li className="px-3 py-6 text-center text-sm text-muted-foreground">
            No hay destacados elegidos: la home muestra los últimos productos cargados.
          </li>
        )}
        {ids.map((id, i) => {
          const p = byId.get(id)!;
          return (
            <li key={id} className="flex items-center gap-3 px-3 py-2 text-sm">
              <span className="w-5 text-right text-muted-foreground">{i + 1}</span>
              <div className="relative size-10 shrink-0 overflow-hidden rounded bg-muted">
                {p.image && <Image src={productImageUrl(p.image)} alt="" fill sizes="40px" className="object-cover" />}
              </div>
              <span className="flex-1">
                {p.name}
                {!p.active && <span className="ml-2 text-xs text-amber-700 dark:text-amber-400">(oculto: no se muestra)</span>}
                {p.active && p.stock === 0 && <span className="ml-2 text-xs text-muted-foreground">(agotado)</span>}
              </span>
              <span className="w-20 text-right text-muted-foreground">{formatPrice(p.price)}</span>
              <div className="flex gap-1">
                <Button variant="outline" size="icon-sm" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Subir ${p.name}`}>
                  ↑
                </Button>
                <Button
                  variant="outline"
                  size="icon-sm"
                  disabled={i === ids.length - 1}
                  onClick={() => move(i, 1)}
                  aria-label={`Bajar ${p.name}`}
                >
                  ↓
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => change(ids.filter((x) => x !== id))}
                  aria-label={`Quitar ${p.name}`}
                  className="text-muted-foreground hover:text-destructive"
                >
                  ✕
                </Button>
              </div>
            </li>
          );
        })}
      </ol>

      {ids.length < max ? (
        <div className="relative">
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && matches[0]) {
                e.preventDefault();
                change([...ids, matches[0].id]);
                setQuery("");
              }
              if (e.key === "Escape") setQuery("");
            }}
            placeholder={`Buscar un producto para agregar (quedan ${max - ids.length} lugares)…`}
          />
          {words.length > 0 && (
            <ul className="absolute inset-x-0 top-full z-10 mt-1 divide-y rounded-lg border bg-background shadow-lg">
              {matches.length === 0 && <li className="px-3 py-2 text-sm text-muted-foreground">Sin resultados.</li>}
              {matches.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => {
                      change([...ids, p.id]);
                      setQuery("");
                    }}
                    className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-muted/50"
                  >
                    <span className="flex-1">
                      {p.name}
                      {!p.active && <span className="ml-2 text-xs text-muted-foreground">(oculto en la web)</span>}
                    </span>
                    <span className="text-muted-foreground">{p.stock === 0 ? "agotado" : `stock ${p.stock}`}</span>
                    <span className="w-24 text-right">{formatPrice(p.price)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Ya hay {max} destacados: quitá uno para agregar otro.</p>
      )}

      <div className="flex items-center gap-3">
        <Button onClick={save} disabled={pending || !dirty}>
          {pending ? "Guardando…" : "Guardar"}
        </Button>
        {dirty && !pending && <span className="text-sm text-amber-700 dark:text-amber-400">Hay cambios sin guardar.</span>}
        {result.ok && !dirty && <span className="text-sm text-green-700 dark:text-green-400">Guardado: ya se ve en la home.</span>}
        {result.error && <span className="text-sm text-destructive">{result.error}</span>}
      </div>
    </div>
  );
}
