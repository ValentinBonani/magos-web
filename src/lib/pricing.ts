// Precio de venta = precio de adquisición + % de ganancia sobre el costo, sin redondeo
// (se redondea solo al peso, porque los precios no tienen centavos).
// Ej.: costo $10.000 con 30% -> $13.000.
export function salePrice(cost: number, marginPercent: number) {
  return Math.round((cost * (100 + marginPercent)) / 100);
}

export const MAX_MARGIN_PERCENT = 1000;
