import type { Metadata } from "next";
import { Logo } from "@/components/theme";
import { ThemeToggle } from "@/components/theme-toggle";
import { ExternalLink, LogOut } from "lucide-react";
import Link from "next/link";
import { count, eq, inArray } from "drizzle-orm";
import { buttonVariants } from "@/components/ui/button";
import { db } from "@/db";
import { orders, productRequests } from "@/db/schema";
import { requireAdmin } from "@/lib/auth";
import { countLowStock } from "@/lib/low-stock";
import { NEEDS_ATTENTION } from "@/lib/order-rules";
import { cn } from "@/lib/utils";
import { signOut } from "../actions";
import { AdminNav, MobileSidebar } from "./sidebar";

export const metadata: Metadata = { title: "Panel — Magos del Sur" };

export default async function PanelLayout({ children }: LayoutProps<"/admin">) {
  const admin = await requireAdmin();
  const [[{ pending }], lowStock, [{ requests }]] = await Promise.all([
    db.select({ pending: count() }).from(orders).where(inArray(orders.status, NEEDS_ATTENTION)),
    countLowStock(),
    db.select({ requests: count() }).from(productRequests).where(eq(productRequests.status, "pendiente")),
  ]);

  const brand = (
    <Link href="/admin" className="flex items-center gap-2">
      <Logo className="h-9 w-auto" />
      <span className="text-sm font-medium text-muted-foreground">Panel</span>
    </Link>
  );

  // Contenido de la barra lateral (fija en escritorio, desplegable en celular).
  const sidebar = (
    <div className="flex h-full flex-col gap-6 overflow-y-auto p-4">
      {brand}
      <AdminNav pending={pending} lowStock={lowStock} requests={requests} />
      <div className="mt-auto space-y-3 border-t pt-4">
        <p className="truncate px-1 text-xs text-muted-foreground" title={admin.email ?? undefined}>
          {admin.email}
        </p>
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <Link
            href="/"
            target="_blank"
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "flex-1")}
          >
            Ver tienda
            <ExternalLink className="size-3.5" aria-hidden="true" />
          </Link>
          <form action={signOut}>
            <button type="submit" className={buttonVariants({ variant: "ghost", size: "sm" })}>
              <LogOut className="size-3.5" aria-hidden="true" />
              Salir
            </button>
          </form>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex flex-1">
      <aside className="sticky top-0 hidden h-svh w-60 shrink-0 border-r bg-sidebar text-sidebar-foreground lg:block">
        {sidebar}
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <MobileSidebar
          header={
            <>
              {brand}
              <ThemeToggle className="ml-auto" />
            </>
          }
        >
          {sidebar}
        </MobileSidebar>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
