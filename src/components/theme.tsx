import Image from "next/image";

// Modo oscuro: clase `dark` en <html>. Se elige así:
// 1) lo que el visitante eligió con el botón (localStorage "theme");
// 2) si no, la preferencia del sistema; si el sistema no informa nada, oscuro.
// El script corre en <head> antes de pintar, para que no parpadee.
export const THEME_STORAGE_KEY = "theme";

const themeScript = `(function(){var t;try{t=localStorage.getItem("${THEME_STORAGE_KEY}")}catch(e){}if(t!=="light"&&t!=="dark")t=window.matchMedia&&window.matchMedia("(prefers-color-scheme: light)").matches?"light":"dark";document.documentElement.classList.toggle("dark",t==="dark")})()`;

export function ThemeScript() {
  return <script dangerouslySetInnerHTML={{ __html: themeScript }} />;
}

// El logo tiene negro (y es semitransparente): siempre va sobre fondo claro. En modo
// oscuro las zonas donde aparece se fuerzan a claro (clase .light o degradé).
export function Logo({ className, priority }: { className?: string; priority?: boolean }) {
  return (
    <Image
      src="/logo.png"
      alt="Magos del Sur"
      width={1200}
      height={812}
      priority={priority}
      className={className}
    />
  );
}
