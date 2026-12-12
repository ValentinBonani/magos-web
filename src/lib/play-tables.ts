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

// Milisegundos -> "2 h 15 min" (los negativos, como positivos).
export function formatDuration(ms: number) {
  const total = Math.floor(Math.abs(ms) / 60_000);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return `${h} h ${String(m).padStart(2, "0")} min`;
}

const timeFormatter = new Intl.DateTimeFormat("es-AR", {
  timeZone: "America/Argentina/Buenos_Aires",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

// "18:05" en horario de Argentina.
export function formatTime(date: Date | number) {
  return timeFormatter.format(date);
}

// Hora del pedido, para los componentes de servidor (se renderizan una vez por pedido;
// el reloj del navegador sigue desde ahí).
export function requestTime() {
  return Date.now();
}
