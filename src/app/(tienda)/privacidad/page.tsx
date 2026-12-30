import type { Metadata } from "next";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: "Privacidad — Magos del Sur" };

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-3xl font-semibold">Privacidad</h1>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold">Cómo medimos el uso de la web</h2>
        <p>
          Para saber qué juegos y eventos interesan más, registramos las páginas que se visitan, las búsquedas, lo que se
          agrega al carrito, los pedidos y encargos que se hacen, y los clics en nuestros links de contacto. También si se
          entró desde un celular o una computadora y desde qué sitio se llegó.
        </p>
        <p>
          Lo hacemos sin identificarte: en ese registro no guardamos tu nombre, email, teléfono ni dirección IP. Cada
          visita lleva un código al azar que se borra al cerrar la pestaña, así que no podemos reconocerte si volvés otro
          día. No usamos esta información para publicidad ni la compartimos con otras empresas para ese fin.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold">Los datos que nos dejás</h2>
        <p>
          Cuando hacés un pedido o un encargo te pedimos tus datos de contacto para poder responderte, avisarte cómo va y
          entregártelo. Por seguridad, con cada pedido también guardamos la dirección IP, para frenar pedidos falsos. También la
          guardamos por un día si se prueba un código de gift card que no existe.
        </p>
        <p>
          Podés pedirnos ver, corregir o borrar tus datos escribiendo a{" "}
          <a href={`mailto:${SITE.email}`} className="text-primary hover:underline">
            {SITE.email}
          </a>
          .
        </p>
      </section>
    </div>
  );
}
