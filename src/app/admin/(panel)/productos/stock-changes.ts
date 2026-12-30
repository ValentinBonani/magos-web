"use client";

import { useSyncExternalStore } from "react";

// Cambios de stock hechos en la lista de productos y todavía sin guardar. Viven fuera de
// los componentes y en sessionStorage para no perderse al buscar, filtrar, ordenar o
// recargar. `stock` es el que había al hacer el cambio.
export type StockChange = { name: string; stock: number; delta: number };
export type StockChanges = Readonly<Record<string, StockChange>>;

export const MAX_STOCK = 100000;
const KEY = "magos-stock-pendiente";
const EMPTY: StockChanges = {};

let changes: StockChanges | null = null;
const listeners = new Set<() => void>();

function getSnapshot(): StockChanges {
  if (changes === null) {
    try {
      changes = JSON.parse(sessionStorage.getItem(KEY) ?? "{}") as StockChanges;
    } catch {
      changes = EMPTY;
    }
  }
  return changes;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function update(next: StockChanges) {
  changes = next;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(next));
  } catch {}
  listeners.forEach((l) => l());
}

export function useStockChanges() {
  return useSyncExternalStore(subscribe, getSnapshot, () => EMPTY);
}

// Deja pendiente que el producto pase de `stock` a `target` (si es igual, no hay cambio).
export function setPendingStock(id: string, name: string, stock: number, target: number) {
  const delta = Math.min(MAX_STOCK, Math.max(0, target)) - stock;
  if (delta === 0) return discardChanges([id]);
  update({ ...getSnapshot(), [id]: { name, stock, delta } });
}

export function discardChanges(ids: string[]) {
  const drop = new Set(ids);
  update(Object.fromEntries(Object.entries(getSnapshot()).filter(([id]) => !drop.has(id))));
}
