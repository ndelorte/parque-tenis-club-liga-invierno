import { Notice } from "@/components/admin/states"
import { defaultStoryDay } from "@/lib/circuito/dayStory"
import type { DayStoryRead } from "@/lib/data/circuito/dayStory"
import { getArgentinaDateKey } from "@/lib/dates/argentina"
import { circuitoFontFamilies } from "@/lib/fonts/circuito"
import { DayStoryDownload } from "./DayStoryDownload"

/** Descargar la historia de Instagram con los partidos de un día del torneo (H9). No se publica nada solo. */
export async function DayStorySection({
  edition,
  load,
}: {
  edition: { name: string; slug: string }
  load: () => Promise<DayStoryRead> // getMonthlyDayStory o getMasterDayStory
}) {
  const data = await load().catch((error) => {
    console.error("[Circuito] cronograma del día:", error)
    return null
  })
  return (
    <section aria-labelledby="cronograma" className="mb-8 mt-[22px]">
      <h2 id="cronograma" className="mb-2 font-heading text-xl font-bold uppercase">
        Historia del día
      </h2>
      {!data ? (
        <Notice variant="error" title="No se pudieron leer los partidos">
          Actualizá la página para armar la historia.
        </Notice>
      ) : (
        <div className="grid gap-3">
          {!data.venuesKnown && (
            <Notice variant="error" title="No se pudieron leer las sedes">
              La historia sale sin la sede de cada partido. Actualizá la página para volver a intentar.
            </Notice>
          )}
          <DayStoryDownload
            tournament={edition.name}
            editionSlug={edition.slug}
            days={data.days}
            defaultDay={defaultStoryDay(data.days, getArgentinaDateKey())}
            fonts={circuitoFontFamilies}
          />
        </div>
      )}
    </section>
  )
}
