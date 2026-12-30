"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { saveStock } from "./actions";
import { discardChanges, setPendingStock, useStockChanges } from "./stock-changes";

const productCount = (n: number) => (n === 1 ? "1 producto" : `${n} productos`);

// Barra fija abajo con los cambios de stock sin guardar y ventana para revisarlos:
// recién se guardan al confirmar ahí.
export function StockSaveBar() {
  const router = useRouter();
  const changes = useStockChanges();
  const entries = Object.entries(changes).sort(([, a], [, b]) => a.name.localeCompare(b.name, "es"));
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  const [savedCount, setSavedCount] = useState(0);
  const [pending, startTransition] = useTransition();

  function discard(ids: string[]) {
    discardChanges(ids);
    if (ids.length === entries.length) dialog.current?.close();
  }

  function save() {
    setError("");
    startTransition(async () => {
      try {
        const result = await saveStock(entries.map(([id, c]) => ({ id, from: c.stock, to: c.stock + c.delta })));
        if ("error" in result) {
          setError(result.error);
        } else if ("conflicts" in result) {
          // Se vendió o editó algo mientras tanto: mantener el +/- sobre el stock actual
          // y volver a pedir confirmación.
          for (const { id, stock } of result.conflicts) {
            const change = changes[id];
            if (stock === null) discardChanges([id]);
            else setPendingStock(id, change.name, stock, stock + change.delta);
          }
          const names = result.conflicts.map((c) => changes[c.id].name).join(", ");
          setError(
            `Todavía no se guardó nada: el stock cambió mientras editabas (${names}). La lista ya está actualizada; revisala y confirmá de nuevo.`,
          );
          router.refresh();
        } else {
          discardChanges(entries.map(([id]) => id));
          setSavedCount(entries.length);
          dialog.current?.close();
        }
      } catch {
        setError("No se pudo confirmar el guardado. Revisá la conexión y probá de nuevo.");
      }
    });
  }

  return (
    <>
      {entries.length > 0 ? (
        <div className="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-background px-4 py-3 shadow-lg">
          <span className="text-sm font-medium">Stock sin guardar: {productCount(entries.length)}</span>
          <Button
            onClick={() => {
              setError("");
              setSavedCount(0);
              dialog.current?.showModal();
            }}
          >
            Revisar y guardar
          </Button>
        </div>
      ) : (
        savedCount > 0 && (
          <p role="status" className="sticky bottom-4 z-20 rounded-lg border bg-background px-4 py-3 text-sm shadow-lg">
            Stock guardado: {productCount(savedCount)}.
          </p>
        )
      )}

      <dialog
        ref={dialog}
        aria-labelledby="stock-dialog-title"
        onCancel={(e) => {
          if (pending) e.preventDefault();
        }}
        className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-lg border bg-background p-0 text-foreground shadow-lg backdrop:bg-black/50"
      >
        <div className="flex max-h-[80svh] flex-col gap-4 p-4">
          <h2 id="stock-dialog-title" className="text-lg font-semibold">
            Cambios de stock
          </h2>
          {error && (
            <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          )}
          <ul className="min-h-0 divide-y overflow-y-auto rounded-lg border">
            {entries.length === 0 && (
              <li className="px-3 py-4 text-center text-sm text-muted-foreground">No quedan cambios para guardar.</li>
            )}
            {entries.map(([id, c]) => (
              <li key={id} className="flex items-center gap-3 px-3 py-2 text-sm">
                <span className="min-w-0 flex-1 break-words">{c.name}</span>
                <span className="whitespace-nowrap tabular-nums">
                  {c.stock} → <strong>{c.stock + c.delta}</strong>
                </span>
                <span
                  className={cn(
                    "w-12 text-right font-medium tabular-nums",
                    c.delta > 0 ? "text-green-700 dark:text-green-400" : "text-destructive",
                  )}
                >
                  {c.delta > 0 ? `+${c.delta}` : `−${-c.delta}`}
                </span>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  disabled={pending}
                  onClick={() => discard([id])}
                  aria-label={`Descartar el cambio de ${c.name}`}
                  title="Descartar este cambio"
                  className="text-muted-foreground hover:text-destructive"
                >
                  ✕
                </Button>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="destructive"
              disabled={pending || entries.length === 0}
              onClick={() => discard(entries.map(([id]) => id))}
              className="mr-auto"
            >
              Descartar todo
            </Button>
            <Button variant="outline" disabled={pending} onClick={() => dialog.current?.close()}>
              Seguir editando
            </Button>
            <Button disabled={pending || entries.length === 0} onClick={save}>
              {pending ? "Guardando…" : "Guardar cambios"}
            </Button>
          </div>
        </div>
      </dialog>
    </>
  );
}
