import type { Metadata } from "next"
import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import { ReglamentoNav } from "@/components/liga/ReglamentoNav"
import { pageMetadata } from "@/lib/seo/metadata"

export const metadata: Metadata = pageMetadata({
  title: "Reglamento | Liga de Invierno y Verano | Parque Tenis Club",
  description: "Resumen del reglamento de la Liga: formato, niveles, horarios, puntos, desempates, WO, lista de buena fe, valores y Ronda Campeonato.",
})

// Resumen del reglamento vigente: content/reglamento/reglamento-liga.html
// (Liga de Verano 26/27), que es de donde sale el PDF. Cada ítem sigue un
// artículo de ese texto; no agregar reglas que no estén ahí.

// Números grandes de la sección "Puntos": tabla de puntuación del Artículo 11.
const POINTS_KEYNUMS = [
  { value: "2", label: "Serie ganada" },
  { value: "1", label: "Serie perdida y jugada" },
  { value: "0", label: "No se presenta" },
]

const sections = [
  { id: "formato", title: "Formato del torneo", items: [
    "Categorías Damas, Caballeros y Mixto, +19 años, cada una en dos divisiones: A y B.",
    "Para que una categoría y división se dispute tienen que inscribirse al menos tres equipos.",
    "Según la cantidad de equipos inscriptos, la organización define cuántas zonas tiene cada categoría. Los equipos se reparten en zonas de cantidades parejas, por sorteo en la sede y con cabezas de serie.",
    "Ronda Base: dentro de cada zona, los equipos juegan todos contra todos, según el cronograma de partidos que establece la organización.",
    "Todos los partidos se juegan en Parque Tenis Club, en tres canchas de polvo de ladrillo.",
  ] },
  { id: "niveles", title: "Niveles A y B", items: [
    "Nivel A: libre.",
    "Nivel B: no pueden participar profesores ni profesoras, jugadores de Intermedia o Primera del Circuito del Parque, ni jugadores de B1 o A de la Copa Amistad.",
    "El capitán es responsable de que todo su equipo respete la categoría en la que se inscribió. Ante cualquier duda, consultá a los organizadores.",
  ] },
  { id: "serie", title: "La serie", items: [
    "Cada serie enfrenta a dos equipos en tres dobles y se define al mejor de tres parciales.",
    "Cada parcial se juega al mejor de tres sets: los dos primeros con tie-break y el tercero, decisivo, por super tie-break.",
    "La formación es libre: cualquier jugador puede jugar en cualquiera de las tres canchas. Antes de empezar, cada equipo presenta quién juega el Doble 1, el Doble 2 y el Doble 3, y esa distribución ya no se puede cambiar.",
    "Los capitanes completan la planilla de resultados con la formación antes de jugar y con los resultados al terminar. Si queda incompleta, ambos equipos pierden un parcial por cada planilla incompleta.",
    "El club provee tres pelotas nuevas para cada encuentro y agua en cada cancha.",
    "Si una serie se juega a continuación de otra y hay retraso, los partidos empiezan en las canchas que estén disponibles, sin esperar a que se liberen las tres.",
  ] },
  { id: "horarios", title: "Días y horarios", items: [
    "Lunes a viernes: 21 hs. Martes, jueves y viernes también a las 19:30 hs.",
    "Sábados: 14, 16 y 18 hs. Domingos: 9, 10:30, 15, 16:30 y 18 hs.",
    "Al inscribirse, el equipo acepta los horarios que la organización establece para su categoría.",
    "La programación de partidos se publica en la página web la semana previa al inicio. Para la Ronda Campeonato y los Repechajes, está disponible desde el miércoles anterior de cada semana.",
  ] },
  { id: "puntos", title: "Sistema de puntos", keynums: POINTS_KEYNUMS, items: [
    "Los puntos se suman por serie (el enfrentamiento completo entre dos equipos en las tres canchas), no por cancha.",
  ] },
  { id: "desempates", title: "Desempates", items: [
    "Al terminar la Ronda Base, el orden de clasificación se define primero por la mayor cantidad de puntos.",
    "En caso de empate se toma la diferencia entre partidos ganados y perdidos, contando cada una de las tres canchas de la serie; después, la diferencia entre sets ganados y perdidos y, por último, la diferencia entre games ganados y perdidos.",
  ] },
  { id: "wo", title: "Walkover", items: [
    "WO de cancha: si un equipo no puede presentar pareja para las tres canchas, se da por WO la cancha 3 y se juegan las canchas 1 y 2. El equipo que da el WO pierde la cancha 3 por 6-0 6-0.",
    "WO general: si un equipo no se presenta, o presenta pareja en menos de dos canchas, pierde la serie y las tres canchas quedan 6-0 6-0 a favor del rival. El equipo que da el WO general suma 0 puntos.",
    "Si un WO, de cancha o general, se avisa con menos de 24 hs de anticipación al partido, el equipo debe abonar la totalidad del valor de la fecha.",
  ] },
  { id: "listas", title: "Inscripción y lista de buena fe", items: [
    "La inscripción se hace desde el formulario de la página web, dentro del plazo establecido.",
    "Cada equipo designa un capitán, que carga la lista de buena fe y es el contacto con la organización.",
    "Solo pueden jugar los jugadores declarados en la lista de buena fe del equipo, en la categoría y división en que fueron incluidos.",
    "No hace falta ordenar la lista por nivel de juego.",
    "Se pueden incorporar jugadores hasta antes del comienzo de la cuarta fecha de cada equipo, informando a los organizadores nombre, apellido, DNI y fecha de nacimiento.",
    "Si el capitán no presenta la lista de buena fe en plazo y forma, la inscripción se da por inexistente y no se reintegra lo abonado.",
  ] },
  { id: "valores", title: "Valores y fechas", items: [
    "Inscripción por equipo: $150.000, a pagar antes del inicio del torneo.",
    "Cada fecha: $108.000 por equipo, a pagar en su totalidad el mismo día del partido y antes de comenzar.",
    "La Liga de Verano se disputa de diciembre a febrero y la Liga de Invierno de julio a septiembre.",
    "Liga de Verano 26/27: sorteo el 2 de diciembre de 2026; se juega del 9 de diciembre de 2026 al 28 de febrero de 2027.",
    "El equipo que no cumpla con el pago de la inscripción o incurra en conductas antideportivas pierde los puntos obtenidos y es expulsado del torneo.",
  ] },
  { id: "ronda-campeonato", title: "Ronda Campeonato", items: [
    "Los equipos mejor clasificados de cada zona juegan una o más rondas de eliminación para definir al campeón.",
    "Los cabezas de serie del cuadro se eligen por la mejor suma de clasificaciones de los cuatro, cinco o seis primeros jugadores de cada equipo, según corresponda; el resto del cuadro se completa por sorteo.",
    "Al terminar cada partido, los ganadores entregan la planilla de resultados para que la organización la controle antes de programar la ronda siguiente. Si no la entregan, pierden el partido.",
  ] },
]

export default function ReglamentoPage() {
  return (
    <main className="mx-auto max-w-6xl px-4 pb-20 pt-8 sm:px-6">
      <Link href="/ligas-invierno-verano" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary"><ArrowLeft aria-hidden="true" className="size-4" /> Liga Invierno / Verano</Link>
      <header className="mt-6 border-b border-border pb-8">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">En la cancha</p>
        <h1 className="mt-2 font-heading text-4xl font-extrabold uppercase text-balance text-foreground sm:text-6xl">Reglamento</h1>
        <p className="mt-3 max-w-2xl text-base text-muted-foreground">Resumen del reglamento de la Liga de Verano 26/27, desde la Ronda Base hasta la definición. El texto completo está en el PDF.</p>
      </header>
      <div className="mt-8 grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <nav aria-label="Índice del reglamento" className="min-w-0 self-start lg:sticky lg:top-28">
          <ReglamentoNav sections={sections.map(({ id, title }) => ({ id, title }))} />
        </nav>
        <div className="min-w-0">
          {sections.map((section, index) => (
            <section id={section.id} key={section.id} className="scroll-mt-28 border-b border-border py-8 first:pt-0">
              <div className="flex items-baseline gap-4"><span className="font-heading text-2xl font-bold tabular-nums text-primary">{String(index + 1).padStart(2, "0")}</span><h2 className="font-heading text-2xl font-bold text-balance text-foreground sm:text-3xl">{section.title}</h2></div>
              {"keynums" in section && section.keynums && (
                <div className="mt-5 flex flex-wrap gap-3">
                  {section.keynums.map((kn) => (
                    <div key={kn.label} className="min-w-[7.5rem] rounded-md bg-board px-4 py-3 text-board-foreground">
                      <p className="font-heading text-4xl font-extrabold leading-none tabular-nums">{kn.value}</p>
                      <p className="mt-1 text-sm text-board-foreground/80">{kn.label}</p>
                    </div>
                  ))}
                </div>
              )}
              <ul className="mt-5 space-y-3 pl-10">{section.items.map(item => <li key={item} className="relative leading-relaxed text-foreground before:absolute before:-left-5 before:top-[0.65em] before:size-1.5 before:rounded-full before:bg-primary">{item}</li>)}</ul>
            </section>
          ))}
        </div>
      </div>
    </main>
  )
}
