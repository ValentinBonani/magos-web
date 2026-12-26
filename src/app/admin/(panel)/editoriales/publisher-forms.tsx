"use client";

import { startTransition, useActionState, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  createPublisher,
  deletePublisher,
  updatePublisher,
  type PublisherState,
} from "./actions";

function MarginInput({ defaultValue }: { defaultValue?: number }) {
  return (
    <div className="flex w-28 shrink-0 items-center gap-1">
      <Input
        name="marginPercent"
        type="number"
        min={0}
        max={1000}
        step={1}
        defaultValue={defaultValue}
        placeholder="30"
        aria-label="% de ganancia"
        required
      />
      <span className="text-sm text-muted-foreground">%</span>
    </div>
  );
}

export function NewPublisherForm() {
  // React vacía el formulario solo después de enviarlo.
  const [state, formAction, pending] = useActionState<PublisherState, FormData>(
    createPublisher,
    {},
  );

  return (
    <form action={formAction} className="space-y-1 border-t pt-3">
      <div className="flex flex-wrap gap-2">
        <Input name="name" placeholder="Nueva editorial" required className="min-w-40 flex-1" />
        <MarginInput />
        <Button type="submit" disabled={pending}>
          Agregar
        </Button>
      </div>
      {state.error && <p className="text-sm text-destructive">{state.error}</p>}
    </form>
  );
}

export function PublisherRow({
  id,
  name,
  marginPercent,
  productCount,
  pricedCount,
  customCount,
}: {
  id: string;
  name: string;
  marginPercent: number;
  productCount: number;
  pricedCount: number;
  customCount: number;
}) {
  const [editing, setEditing] = useState(false);
  // % nuevo mientras se pregunta si aplicarlo a los productos ya cargados.
  const [asking, setAsking] = useState<number | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [updateState, updateAction, updating] = useActionState<PublisherState, FormData>(
    async (prev, formData) => {
      const result = await updatePublisher(id, prev, formData);
      setAsking(null);
      if (result.ok) setEditing(false);
      return result;
    },
    {},
  );

  function save(applyToProducts: boolean) {
    const formData = new FormData(formRef.current!);
    if (applyToProducts) formData.set("applyToProducts", "1");
    startTransition(() => updateAction(formData));
  }

  // onSubmit (y no action) para que React no vacíe los campos al preguntar o si hay errores.
  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const margin = Number(new FormData(e.currentTarget).get("marginPercent"));
    if (margin !== marginPercent && pricedCount > 0) setAsking(margin);
    else save(false);
  }

  function stopEditing() {
    setAsking(null);
    setEditing(false);
  }

  const products = (n: number) => `${n} ${n === 1 ? "producto" : "productos"}`;
  const withoutCost = productCount - pricedCount;
  const [deleteState, deleteAction, deleting] = useActionState<PublisherState>(
    deletePublisher.bind(null, id),
    {},
  );

  const error = updateState.error ?? deleteState.error;

  return (
    <li className="space-y-1 py-2">
      {editing ? (
        <form
          ref={formRef}
          onSubmit={handleSubmit}
          onChange={() => setAsking(null)}
          className="flex flex-wrap gap-2"
        >
          <Input name="name" defaultValue={name} autoFocus required className="min-w-40 flex-1" />
          <MarginInput defaultValue={marginPercent} />
          {asking === null ? (
            <>
              <Button type="submit" size="sm" disabled={updating}>
                {updating ? "Guardando…" : "Guardar"}
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={stopEditing}>
                Cancelar
              </Button>
            </>
          ) : (
            <div className="w-full space-y-2 rounded-lg border border-primary/40 bg-primary/5 p-3 text-sm">
              <p className="font-medium">
                ¿Aplicar el {asking}% también a {pricedCount === 1 ? "su producto ya cargado" : `sus ${products(pricedCount)} ya cargados`}?
              </p>
              <p className="text-muted-foreground">
                Se recalcula el precio de venta desde el costo y se ve enseguida en la tienda.
                {customCount > 0 &&
                  ` Ojo: ${products(customCount)} ${customCount === 1 ? "tiene" : "tienen"} un % distinto al de la editorial y también ${customCount === 1 ? "cambia" : "cambian"}.`}
                {withoutCost > 0 &&
                  ` ${products(withoutCost)} sin costo cargado ${withoutCost === 1 ? "conserva" : "conservan"} su precio.`}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" disabled={updating} onClick={() => save(true)}>
                  {updating ? "Guardando…" : "Sí, cambiar los precios"}
                </Button>
                <Button type="button" size="sm" variant="outline" disabled={updating} onClick={() => save(false)}>
                  No, solo para los nuevos
                </Button>
                <Button type="button" size="sm" variant="ghost" disabled={updating} onClick={stopEditing}>
                  Cancelar
                </Button>
              </div>
            </div>
          )}
        </form>
      ) : (
        <div className="flex items-center gap-2">
          <span className="flex-1">
            {name}{" "}
            <span className="text-sm text-muted-foreground">
              ({productCount} {productCount === 1 ? "producto" : "productos"})
            </span>
          </span>
          <span className="w-16 text-right font-medium tabular-nums">{marginPercent}%</span>
          <Button size="xs" variant="ghost" onClick={() => setEditing(true)}>
            Editar
          </Button>
          <form action={deleteAction}>
            <Button
              type="submit"
              size="xs"
              variant="ghost"
              className="text-destructive"
              disabled={deleting || productCount > 0}
              title={productCount > 0 ? "Tiene productos" : undefined}
            >
              Borrar
            </Button>
          </form>
        </div>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}
      {!editing && !!updateState.repriced && (
        <p className="text-sm text-primary" role="status">
          Se {updateState.repriced === 1 ? "actualizó" : "actualizaron"} {products(updateState.repriced)} al {marginPercent}%.
        </p>
      )}
    </li>
  );
}
