import type { Metadata } from "next";
import Image from "next/image";

export const metadata: Metadata = { title: "Nosotros — Magos del Sur" };

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header className="space-y-2">
        <h1 className="text-4xl font-semibold">Nosotros</h1>
        <p className="text-2xl text-primary">
          Mucho más que una tienda: un lugar para encontrarnos y jugar.
        </p>
      </header>
      <div className="grid items-center gap-8 lg:grid-cols-2">
        {/* En celular la foto va arriba del texto; en pantallas grandes, a la derecha. */}
        <Image
          src="/nosotros.jpg"
          alt="Leve, Valen y Sofi en la puerta de Magos del Sur"
          width={2560}
          height={1440}
          sizes="(min-width: 1024px) 496px, 100vw"
          loading="eager"
          fetchPriority="high"
          className="h-auto w-full rounded-2xl lg:order-last"
        />
        <div className="space-y-4 text-xl leading-relaxed text-muted-foreground">
          <p>
            En Magos del Sur creemos que los juegos son mucho más que una forma de
            entretenimiento: son una excusa para compartir, conocer gente, hacer amigos y vivir
            grandes aventuras.
          </p>
          <p>
            Por eso creamos un espacio diferente en el corazón de Quilmes: un bar lúdico y tienda
            dedicado a los juegos de mesa modernos, los juegos de rol y los Trading Card Games
            (TCG). Un lugar donde podés venir a tomar o comer algo, descubrir nuevos juegos,
            sentarte a jugar con amigos o sumarte a una mesa aunque hayas llegado sin conocer a
            nadie.
          </p>
        </div>
      </div>
      <div className="space-y-4 text-xl leading-relaxed text-muted-foreground">
        <p>
          Contamos con una enorme ludoteca a disposición para que puedas explorar, aprender y
          disfrutar de cientos de experiencias diferentes. Además, organizamos partidas y
          campañas de rol, torneos, presentaciones, lanzamientos, encuentros con diseñadores y
          editoriales, talleres y muchas otras actividades.
        </p>
        <p>
          Pero nuestro verdadero objetivo va más allá de los juegos: queremos construir una
          comunidad. Que Magos del Sur se convierta en un punto de encuentro para quienes ya
          comparten esta pasión y para quienes tienen curiosidad por descubrirla. Un espacio
          inclusivo, seguro y divertido, donde todas las personas tengan su lugar, sin importar
          su experiencia o cuánto sepan de juegos.
        </p>
        <p>
          Detrás de este proyecto estamos Leve, Valen y Sofi, tres quilmeños unidos por una
          misma pasión y con una larga trayectoria vinculada al mundo de los juegos, que
          apuestan por construir este espacio.
        </p>
      </div>
      <p className="text-2xl font-semibold text-primary">Sumate!</p>
    </div>
  );
}
