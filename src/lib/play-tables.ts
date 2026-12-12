// Utilidades de las mesas de juego.

// "Mesa 2" antes que "Mesa 10".
export function compareNames(a: { name: string }, b: { name: string }) {
  return a.name.localeCompare(b.name, "es", { numeric: true, sensitivity: "base" });
}

// 120 -> "2 h", 90 -> "1 h 30 min", 45 -> "45 min".
export function formatMinutes(total: number) {
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}
