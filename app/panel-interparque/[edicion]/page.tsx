import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { ClipboardList, Users } from "lucide-react"
import { buttonVariants } from "@/components/ui/button"
import { AdminShell, AdminPageHeader } from "@/components/admin/admin-shell"
import { EmptyState, InlineError, Notice } from "@/components/admin/states"
import { getInterparqueEditionByNumber, getInterparqueMatches, getInterparquePlayers } from "@/lib/data/interparque"
import { INTERPARQUE_EDITION_SECTIONS } from "@/components/admin/panels"
import { ChampionsForm } from "@/components/admin/interparque/ChampionsForm"
import { EditionSettingsForm } from "@/components/admin/interparque/EditionSettingsForm"
import { editionLabel } from "@/lib/interparque/editions"
import { MatchForm } from "@/components/admin/interparque/MatchForm"
import { NewMatchForm } from "@/components/admin/interparque/NewMatchForm"
import { ProfilesForm } from "@/components/admin/interparque/ProfilesForm"
import { plural } from "@/lib/circuito/tournamentLanding"
import { getAllActivePlayers } from "@/lib/data/circuito/participants"
import { interparqueWithoutProfile } from "@/lib/parque-coin/awards"
import type { InterparqueMatch } from "@/lib/data/interparque"

// El panel debe mostrar siempre datos frescos (las lecturas ya no usan cookies).
export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Edición | Panel de carga | Interparque",
  description: "Dashboard interno para cargar partidos y resultados de Interparque.",
}

function groupByDate(matches: InterparqueMatch[]) {
  const groups = new Map<string, InterparqueMatch[]>()
  for (const match of matches) {
    const key = match.match_date ?? "Sin fecha"
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(match)
  }
  return groups
}

function fmtGroupDate(key: string) {
  if (key === "Sin fecha") return key
  const dt = new Date(key + "T12:00:00")
  return dt.toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" })
}

export default async function PanelInterparqueEditionPage({
  params,
}: {
  params: Promise<{ edicion: string }>
}) {
  const { edicion } = await params
  const number = /^\d+$/.test(edicion) ? Number.parseInt(edicion, 10) : 0
  const edition = number > 0 ? await getInterparqueEditionByNumber(number) : null
  if (!edition) notFound()

  const [matches, players, profiles] = await Promise.all([
    getInterparqueMatches(edition.id),
    getInterparquePlayers(edition.id),
    getAllActivePlayers().catch(() => null), // sin la lista, lo demás se puede cargar igual
  ])
  const withoutProfile = interparqueWithoutProfile({ editions: [edition], players })[0]?.players ?? 0

  const groups = groupByDate(matches)

  return (
    <AdminShell
      panel="interparque"
      context={editionLabel(edition.number)}
      currentSection="nuevo-partido"
      sections={INTERPARQUE_EDITION_SECTIONS}
      publicHref={`/interparque/${edition.number}`}
    >
      <AdminPageHeader
        title={`Interparque, ${editionLabel(edition.number)}`}
        crumbs={[{ label: "Ediciones", href: "/panel-interparque" }, { label: editionLabel(edition.number) }]}
        lede="Cargá jugadores nuevos, partidos y resultados. La tabla de posiciones se calcula sola a partir de los resultados cargados."
      />

      <section id="nuevo-partido" aria-labelledby="nuevo-partido-titulo" className="scroll-mt-32">
        <h2 id="nuevo-partido-titulo" className="mb-2 mt-[22px] font-heading text-xl font-bold uppercase">
          Nuevo partido
        </h2>
        <NewMatchForm editionId={edition.id} initialPlayers={players} />
      </section>

      <section id="partidos" aria-labelledby="partidos-titulo" className="scroll-mt-32">
        <h2 id="partidos-titulo" className="mb-2 mt-[22px] font-heading text-xl font-bold uppercase">
          Partidos cargados
        </h2>
        {matches.length === 0 ? (
          <EmptyState
            title="Todavía no hay partidos cargados"
            icon={ClipboardList}
            action={
              <a href="#nuevo-partido" className={buttonVariants({ className: "min-h-11 bg-accent px-4 text-[15px] font-bold text-accent-foreground hover:bg-accent-dark" })}>
                Cargar partido
              </a>
            }
          >
            Cuando cargues el primero aparece acá, agrupado por fecha. La tabla de posiciones se calcula sola.
          </EmptyState>
        ) : (
          <div className="space-y-5">
            {Array.from(groups.entries()).map(([dateKey, dateMatches]) => (
              <div key={dateKey} className="overflow-hidden rounded-lg border border-border bg-card">
                <div className="border-b border-border bg-surface px-4 py-2">
                  <p className="font-bold capitalize text-foreground">{fmtGroupDate(dateKey)}</p>
                </div>
                {dateMatches.map((match) => (
                  <MatchForm key={match.id} match={match} players={players} />
                ))}
              </div>
            ))}
          </div>
        )}
      </section>

      <section id="edicion" aria-labelledby="edicion-titulo" className="scroll-mt-32">
        <h2 id="edicion-titulo" className="mb-2 mt-[22px] font-heading text-xl font-bold uppercase">
          Edición
        </h2>
        <EditionSettingsForm edition={edition} />
      </section>

      <section id="campeones" aria-labelledby="campeones-titulo" className="scroll-mt-32">
        <h2 id="campeones-titulo" className="mb-2 mt-[22px] font-heading text-xl font-bold uppercase">
          Campeones
        </h2>
        {players.length === 0 ? (
          <EmptyState title="Todavía no hay jugadores en esta edición" icon={Users}>
            Cuando cargues partidos con jugadores nuevos aparecen acá para marcar a los campeones.
          </EmptyState>
        ) : (
          <ChampionsForm players={players} />
        )}
      </section>

      <section id="fichas" aria-labelledby="fichas-titulo" className="scroll-mt-32">
        <h2 id="fichas-titulo" className="mb-1 mt-[22px] font-heading text-xl font-bold uppercase">
          Fichas de los jugadores
        </h2>
        <p className="mb-3 max-w-[60ch] text-sm text-muted-foreground">
          Elegí qué ficha del club es cada jugador de esta edición. No cambia la tabla ni la página pública.
        </p>
        {withoutProfile > 0 && (
          <Notice variant="error" title={`${plural(withoutProfile, "jugador sin ficha", "jugadores sin ficha")} en esta edición`} className="mb-3">
            No cobran Parque Coin hasta que elijas su ficha. Lo que ya ganaron se acredita al elegirla o, si Parque Coin todavía no empezó, cuando empiece.
          </Notice>
        )}
        {players.length === 0 ? (
          <EmptyState title="Todavía no hay jugadores en esta edición" icon={Users}>
            Cuando cargues partidos con jugadores nuevos aparecen acá.
          </EmptyState>
        ) : profiles ? (
          <ProfilesForm players={players} profiles={profiles} />
        ) : (
          <InlineError>No se pudieron leer las fichas del club. Actualizá la página.</InlineError>
        )}
      </section>
    </AdminShell>
  )
}
