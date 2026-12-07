import Image from "next/image";
import { cn } from "@/lib/utils";

// Modo oscuro: clase `dark` en <html>. Se elige así:
// 1) lo que el visitante eligió con el botón (localStorage "theme");
// 2) si no, la preferencia del sistema; si el sistema no informa nada, oscuro.
// El script corre en <head> antes de pintar, para que no parpadee.
export const THEME_STORAGE_KEY = "theme";

const themeScript = `(function(){var t;try{t=localStorage.getItem("${THEME_STORAGE_KEY}")}catch(e){}if(t!=="light"&&t!=="dark")t=window.matchMedia&&window.matchMedia("(prefers-color-scheme: light)").matches?"light":"dark";document.documentElement.classList.toggle("dark",t==="dark")})()`;

export function ThemeScript() {
  return <script dangerouslySetInnerHTML={{ __html: themeScript }} />;
}

// Logo con versión para el modo oscuro (public/logo-oscuro.png, generado desde el logo
// oficial assets/logo-dark.jpg con scripts/make-logo-dark.mjs). Se muestran por CSS
// para no depender de JS.
export function Logo({ className, priority }: { className?: string; priority?: boolean }) {
  return (
    <>
      <Image
        src="/logo.png"
        alt="Magos del Sur"
        width={1200}
        height={812}
        priority={priority}
        className={cn(className, "dark:hidden")}
      />
      <Image
        src="/logo-oscuro.png"
        alt="Magos del Sur"
        width={1200}
        height={810}
        priority={priority}
        className={cn(className, "hidden dark:block")}
      />
    </>
  );
}
