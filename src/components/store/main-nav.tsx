"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { NAV_MENU, type NavLink } from "./nav";

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

// Cierra algo abierto al cambiar de página (sin efecto: se ajusta durante el render).
function useCloseOnNavigate(pathname: string, close: () => void) {
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    close();
  }
}

const itemClass = "rounded-full whitespace-nowrap px-3 py-1.5 text-sm font-medium transition-colors hover:bg-muted";
const activeClass = "bg-primary/10 text-primary";

// Grupo desplegable del menú de escritorio: se abre al pasar el mouse
// (o con clic/toque, para pantallas táctiles grandes).
function NavDropdown({ label, links, pathname }: { label: string; links: NavLink[]; pathname: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useCloseOnNavigate(pathname, () => setOpen(false));

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const active = links.some((l) => isActive(pathname, l.href));

  return (
    <div
      ref={ref}
      className="relative"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="true"
        className={cn(itemClass, "flex items-center gap-1", active && activeClass)}
      >
        {label}
        <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} aria-hidden="true" />
      </button>
      {open && (
        // pt-2: puente invisible entre el botón y el panel, para no perder el hover.
        <div className="absolute top-full left-0 z-50 pt-2">
          <ul className="min-w-44 rounded-xl border bg-popover p-1 text-popover-foreground shadow-lg">
            {links.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  onClick={() => setOpen(false)}
                  className={cn(
                    "block rounded-lg px-3 py-2 text-sm font-medium hover:bg-muted",
                    isActive(pathname, link.href) && "text-primary",
                  )}
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// Menú de escritorio.
export function DesktopNav() {
  const pathname = usePathname();
  return (
    <nav className="hidden items-center gap-1 lg:flex">
      {NAV_MENU.map((item) =>
        "children" in item ? (
          <NavDropdown key={item.label} label={item.label} links={item.children} pathname={pathname} />
        ) : (
          <Link
            key={item.href}
            href={item.href}
            className={cn(itemClass, item.wideOnly && "hidden xl:block", isActive(pathname, item.href) && activeClass)}
          >
            {item.label}
          </Link>
        ),
      )}
    </nav>
  );
}

// Menú de celular: botón hamburguesa que despliega los links (los grupos, con título).
export function MobileNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useCloseOnNavigate(pathname, () => setOpen(false));

  const linkClass = (href: string) =>
    cn("block rounded-lg px-3 py-2.5 font-medium hover:bg-muted", isActive(pathname, href) && "text-primary");

  return (
    <div className="lg:hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={open ? "Cerrar menú" : "Abrir menú"}
        className="flex size-9 items-center justify-center rounded-full hover:bg-muted"
      >
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2">
          {open ? (
            <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
          ) : (
            <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
          )}
        </svg>
      </button>
      {open && (
        <nav className="absolute inset-x-0 top-full z-40 border-b bg-background shadow-md">
          <ul className="mx-auto max-w-6xl px-4 py-2">
            {NAV_MENU.map((item) =>
              "children" in item ? (
                <li key={item.label} className="py-1">
                  <p className="px-3 pt-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    {item.label}
                  </p>
                  <ul className="pl-3">
                    {item.children.map((link) => (
                      <li key={link.href}>
                        <Link href={link.href} className={linkClass(link.href)}>
                          {link.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </li>
              ) : (
                <li key={item.href}>
                  <Link href={item.href} className={linkClass(item.href)}>
                    {item.label}
                  </Link>
                </li>
              ),
            )}
          </ul>
        </nav>
      )}
    </div>
  );
}
