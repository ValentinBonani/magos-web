"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

// Hora actual que se actualiza sola, para los tiempos de las mesas. Arranca con la hora
// del servidor (así coincide con lo que se renderizó) y avanza cada 15 segundos.
export function useNow(serverNow: number) {
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const timer = setInterval(tick, 15_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

// Vuelve a pedir los datos cada tanto (por si otro admin cambió algo desde otra compu).
export function AutoRefresh({ seconds }: { seconds: number }) {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, seconds * 1000);
    return () => clearInterval(timer);
  }, [router, seconds]);
  return null;
}
