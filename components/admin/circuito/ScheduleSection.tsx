import { Notice } from "@/components/admin/states"
import type { ScheduleGroup } from "@/lib/circuito/scheduleEditor"
import type { VenuesRead } from "@/lib/data/circuito/venues"
import { ScheduleEditor } from "./ScheduleEditor"
import { VenuesNotice } from "./VenueCounts"

/** Día, hora y sede de los partidos de una categoría mensual (H2). */
export function ScheduleSection({
  groups,
  venues,
  editionSlug,
  categorySlug,
}: {
  groups: ScheduleGroup[]
  venues: VenuesRead | null // null: no se pudieron leer
  editionSlug: string
  categorySlug: string
}) {
  return (
    <section aria-labelledby="programacion" className="mt-8">
      <h2 id="programacion" className="mb-1 font-heading text-xl font-bold uppercase">
        Día, hora y sede
      </h2>
      <p className="mb-3 max-w-2xl text-sm text-muted-foreground">
        También podés programar los partidos que todavía no tienen rivales. Cambiá los que necesites y guardalos todos juntos.
      </p>
      <VenuesNotice venues={venues} className="mb-4" />
      {groups.length === 0 ? (
        <Notice variant="error" title="No se pudieron leer los partidos">
          Actualizá la página para volver a intentar.
        </Notice>
      ) : (
        venues && <ScheduleEditor groups={groups} venues={venues.venues} editionSlug={editionSlug} categorySlug={categorySlug} />
      )}
    </section>
  )
}
