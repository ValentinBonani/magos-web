// Filtro de duración de la tienda (sin dependencias: lo usan el servidor y los filtros
// del navegador). "Hasta X" o "más de 2 horas".
export const DURATION_FILTERS = {
  "30": { label: "Hasta 30 min", max: 30 },
  "60": { label: "Hasta 1 hora", max: 60 },
  "120": { label: "Hasta 2 horas", max: 120 },
  "mas-120": { label: "Más de 2 horas", over: 120 },
} as const;

export type DurationFilter = keyof typeof DURATION_FILTERS;

export const isDurationFilter = (v: string | undefined): v is DurationFilter =>
  !!v && Object.hasOwn(DURATION_FILTERS, v);
