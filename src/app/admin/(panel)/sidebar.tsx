"use client";

import {
  BookOpen,
  CalendarDays,
  ChartColumn,
  ClipboardList,
  Coffee,
  Dices,
  Eye,
  Gift,
  Menu,
  Package,
  PackageSearch,
  PiggyBank,
  Settings,
  ShoppingBag,
  Star,
  Store,
  Tags,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

type Item = { href: string; label: string; icon: LucideIcon };

const GROUPS: { title: string; items: Item[] }[] = [
  {
    title: "Ventas",
    items: [
      { href: "/admin/mostrador", label: "Mostrador", icon: Store },
      { href: "/admin/caja", label: "Caja", icon: Wallet },
      { href: "/admin/cuentas", label: "Cuentas", icon: PiggyBank },
      { href: "/admin/pedidos", label: "Pedidos", icon: ShoppingBag },
      { href: "/admin/gift-cards", label: "Gift cards", icon: Gift },
      { href: "/admin/clientes", label: "Clientes", icon: Users },
      { href: "/admin/estadisticas", label: "Estadísticas", icon: ChartColumn },
      { href: "/admin/visitas", label: "Visitas", icon: Eye },
    ],
  },
  {
    title: "Local",
    items: [
      { href: "/admin/mesas", label: "Mesas", icon: Dices },
      { href: "/admin/consumibles", label: "Consumibles", icon: Coffee },
    ],
  },
  {
    title: "Catálogo",
    items: [
      { href: "/admin/productos", label: "Productos", icon: Package },
      { href: "/admin/reposicion", label: "Reposición", icon: PackageSearch },
      { href: "/admin/categorias", label: "Categorías", icon: Tags },
      { href: "/admin/editoriales", label: "Editoriales", icon: BookOpen },
      { href: "/admin/encargos", label: "Encargos", icon: ClipboardList },
    ],
  },
  {
    title: "Web",
    items: [
      { href: "/admin/destacados", label: "Destacados", icon: Star },
      { href: "/admin/eventos", label: "Eventos y mesas", icon: CalendarDays },
      { href: "/admin/configuracion", label: "Configuración", icon: Settings },
    ],
  },
];

// Links del panel, con el activo marcado y los contadores (pedidos a atender, stock bajo,
// encargos pendientes).
export function AdminNav({ pending, lowStock, requests }: { pending: number; lowStock: number; requests: number }) {
  const pathname = usePathname();

  return (
    <nav className="space-y-5">
      {GROUPS.map((group) => (
        <div key={group.title}>
          <p className="px-3 pb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {group.title}
          </p>
          <ul className="space-y-0.5">
            {group.items.map(({ href, label, icon: Icon }) => {
              const active = pathname === href || pathname.startsWith(`${href}/`);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors hover:bg-muted",
                      active && "bg-primary/10 text-primary hover:bg-primary/15",
                    )}
                  >
                    <Icon className="size-4 shrink-0" aria-hidden="true" />
                    <span className="flex-1">{label}</span>
                    {href === "/admin/pedidos" && pending > 0 && (
                      <span className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground">
                        {pending}
                      </span>
                    )}
                    {href === "/admin/productos" && lowStock > 0 && (
                      <span
                        className="rounded-full bg-amber-500 px-1.5 text-xs text-white"
                        title="Productos con stock bajo"
                      >
                        {lowStock}
                      </span>
                    )}
                    {href === "/admin/encargos" && requests > 0 && (
                      <span className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground" title="Encargos pendientes">
                        {requests}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

// Celular/tablet: barra superior con las tres rayitas; la barra lateral se abre encima.
export function MobileSidebar({ header, children }: { header: React.ReactNode; children: React.ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [lastPath, setLastPath] = useState(pathname);

  // Cerrar al navegar.
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <div className="lg:hidden">
      <div className="sticky top-0 z-30 flex items-center gap-2 border-b bg-background px-4 py-2">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Abrir menú"
          aria-expanded={open}
          className="flex size-9 items-center justify-center rounded-full hover:bg-muted"
        >
          <Menu className="size-5" aria-hidden="true" />
        </button>
        {header}
      </div>
      {open && (
        <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Menú del panel">
          <div className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-sidebar text-sidebar-foreground shadow-xl">
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Cerrar menú"
              className="absolute top-3 right-3 flex size-9 items-center justify-center rounded-full hover:bg-muted"
            >
              <X className="size-5" aria-hidden="true" />
            </button>
            {children}
          </div>
        </div>
      )}
    </div>
  );
}
