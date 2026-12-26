"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { track } from "@/lib/track";

function contactOf(link: HTMLAnchorElement) {
  if (link.protocol === "mailto:") return "email";
  if (link.hostname === "wa.me") return "whatsapp";
  if (link.hostname.endsWith("instagram.com")) return "instagram";
  if (link.hostname.endsWith("google.com") && link.pathname.startsWith("/maps")) return "mapa";
  return null;
}

// Registra cada página vista y los clics en los links de contacto de toda la tienda.
export function Tracker() {
  const pathname = usePathname();

  useEffect(() => {
    track({ kind: "pagina" });
  }, [pathname]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const link = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>("a[href]") : null;
      const detail = link && contactOf(link);
      if (detail) track({ kind: "contacto", detail });
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  return null;
}

export function TrackSearch({ query, results }: { query: string; results: number }) {
  useEffect(() => {
    track({ kind: "busqueda", query, results });
  }, [query, results]);
  return null;
}
