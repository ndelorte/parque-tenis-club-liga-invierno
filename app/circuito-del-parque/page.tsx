import type { Metadata } from "next"
import Link from "next/link"
import { getCircuitoEditions } from "@/lib/data/circuito/editions"
import { getCurrentFinalMasterEdition } from "@/lib/data/final-master"
import { getMmActiveEdition } from "@/lib/data/mid-master"
import { buildSeasonCalendar } from "@/lib/circuito/seasonCalendar"
import { getArgentinaMonth, getArgentinaYear } from "@/lib/dates/argentina"
import { SeasonCalendar } from "@/components/circuito/season-calendar"
import { pageMetadata } from "@/lib/seo/metadata"

export const revalidate = 3600

export const metadata: Metadata = pageMetadata({
  title: "Circuito del Parque | Parque Tenis Club",
  description: "Torneos mensuales por categoría, ranking anual y Final Master del Circuito del Parque.",
})

export default async function CircuitoDelParquePage() {
  const now = new Date()
  // Año y mes en hora argentina (el servidor corre en UTC).
  const year = getArgentinaYear(now)

  const [editions, midMaster, finalMaster] = await Promise.all([
    getCircuitoEditions(),
    getMmActiveEdition(),
    getCurrentFinalMasterEdition(),
  ])
  const finalMasterPublished = !!finalMaster && finalMaster.status !== "upcoming"
  const months = buildSeasonCalendar(editions, year, getArgentinaMonth(now))

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-6 pb-4 lg:flex-row lg:items-end lg:justify-between lg:gap-12">
        <h1 className="font-heading text-5xl font-extrabold uppercase leading-[0.9] text-foreground sm:text-6xl lg:text-7xl">
          Temporada {year}
        </h1>
        <p className="max-w-xl text-lg leading-relaxed text-muted-foreground">
          Un torneo por categoría cada mes, con el nombre de un torneo del circuito profesional. Los puntos suman al
          ranking anual y los 8 mejores de cada categoría juegan el Final Master.
        </p>
      </div>

      {/* UX-01: con el Final Master en juego, "¿cuándo juego?" va arriba de todo
          (antes quedaba debajo de 12 tarjetas mensuales). #categorias es el id de
          la grilla de categorías de la edición. */}
      {finalMaster?.status === "active" && (
        <div className="mt-8 border-y-2 border-draw-line">
          <LandingRow
            title="Final Master en juego"
            description="Zonas, horarios y resultados de cada categoría."
            cta="Ver mi categoría"
            href={`/circuito-del-parque/especiales/${finalMaster.slug}#categorias`}
          />
        </div>
      )}

      <div className="mt-8">
        <SeasonCalendar months={months} />
      </div>

      <div className="mt-16 border-t-2 border-draw-line">
        <LandingRow
          title="Ranking"
          description="La tabla de cada categoría, torneo por torneo. Los 8 primeros clasifican al Final Master."
          cta="Ver ranking"
          href="/circuito-del-parque/ranking"
        />
        <LandingRow
          title="Final Master"
          description={
            finalMasterPublished
              ? "El cierre de la temporada: zonas, semifinales y final."
              : "El cierre de la temporada. Hoy, la clasificación provisoria de cada categoría."
          }
          cta={finalMasterPublished ? "Ver torneo" : "Ver clasificados"}
          href={finalMaster && finalMasterPublished ? `/circuito-del-parque/especiales/${finalMaster.slug}` : "/circuito-del-parque/final-master"}
        />
        {midMaster && (
          <LandingRow
            title="Mid Master"
            description="El torneo especial de mitad de año, con zonas y cuadro final."
            cta="Ver torneo"
            href={`/circuito-del-parque/especiales/${midMaster.slug}`}
          />
        )}
      </div>
    </main>
  )
}

function LandingRow({ title, description, cta, href }: { title: string; description: string; cta: string; href: string }) {
  return (
    <Link
      href={href}
      className="group grid grid-cols-1 gap-2 border-b border-border py-6 no-underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring sm:grid-cols-[minmax(0,5fr)_minmax(0,6fr)_auto] sm:items-center sm:gap-8 sm:py-7"
    >
      <span className="font-heading text-3xl font-extrabold uppercase leading-none text-foreground group-hover:underline group-hover:underline-offset-[6px] sm:text-4xl lg:text-5xl">
        {title}
      </span>
      <span className="text-base leading-relaxed text-muted-foreground">{description}</span>
      <span className="font-semibold text-accent-dark sm:text-right">{cta}</span>
    </Link>
  )
}
