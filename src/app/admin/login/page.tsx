import type { Metadata } from "next";
import { Logo } from "@/components/theme";
import { redirect } from "next/navigation";
import { getAdmin } from "@/lib/auth";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Ingresar — Panel Magos del Sur" };

export default async function LoginPage() {
  if (await getAdmin()) redirect("/admin");

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-4 py-12">
      <div className="rounded-2xl p-4 dark:bg-gradient-to-b dark:from-white dark:to-[var(--brand-violet-light)]">
        <Logo className="h-auto w-48" priority />
      </div>
      <LoginForm />
    </main>
  );
}
