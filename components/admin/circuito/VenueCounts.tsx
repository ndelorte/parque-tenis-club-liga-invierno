import { Notice } from "@/components/admin/states"
import { getVenueCounts, getVenues, type VenuesRead } from "@/lib/data/circuito/venues"

/** Por qué no se puede elegir la sede de un partido, si no se puede. */
export function VenuesNotice({ venues, className }: { venues: VenuesRead | null; className?: string }) {
  if (!venues) {
    return (
      <Notice variant="error" title="No se pudieron leer las sedes" className={className}>
        Actualizá la página para cargar el día, la hora y la sede de los partidos.
      </Notice>
    )
  }
  if (!venues.migrationMessage) return null
  return (
    <Notice variant="error" title="Todavía no se puede elegir la sede" className={className}>
      {venues.migrationMessage}
    </Notice>
  )
}

async function load(tournament: "monthly" | "master", categoryIds: readonly string[]) {
  const read = await getVenues()
  return { read, counts: await getVenueCounts(tournament, categoryIds, read.venues) }
}

/** Cuántos partidos hay en cada sede, sumando todas las categorías del torneo (H4). */
export async function VenueCounts({ tournament, categoryIds }: { tournament: "monthly" | "master"; categoryIds: readonly string[] }) {
  const data = await load(tournament, categoryIds).catch(() => null)
  return (
    <section aria-labelledby="sedes" className="mb-8 mt-[22px]">
      <h2 id="sedes" className="mb-2 font-heading text-xl font-bold uppercase">
        Partidos por sede
      </h2>
      {!data ? (
        <Notice variant="error" title="No se pudieron contar los partidos de cada sede">
          Actualizá la página para volver a intentar.
        </Notice>
      ) : (
        <div className="grid gap-3">
          <VenuesNotice venues={data.read} />
          <dl className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
            {data.counts.map(({ venue, matches }) => (
              <div key={venue.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                <dt className="min-w-0">
                  <span className="font-bold">{venue.name}</span>
                  <span className="block text-sm text-muted-foreground">{venue.address}</span>
                </dt>
                <dd className="shrink-0 font-heading text-2xl font-extrabold tabular-nums">{matches}</dd>
              </div>
            ))}
          </dl>
          <p className="text-sm text-muted-foreground">
            {tournament === "monthly"
              ? "Suma todas las categorías: el cuadro y el repechaje, también los partidos sin día o sin rivales todavía. No cuenta los pases libres."
              : "Suma todas las categorías: zonas, semifinales y final, también los partidos sin día o sin rivales todavía."}{" "}
            Los que no tienen sede elegida cuentan en {data.read.venues[0].name}.
          </p>
        </div>
      )}
    </section>
  )
}
