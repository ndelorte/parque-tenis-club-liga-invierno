import Link from "next/link"
import { ChevronDown } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { cn, formatDate } from "@/lib/utils"
import { teamHref } from "@/lib/tournament/seasonRoutes"
import { isSeriesDone, seriesResultLabel, type FixtureRoundGroup } from "@/lib/liga/fixtureRounds"
import type { Series, Team } from "@/lib/tournament/types"
import { TeamMedals } from "./medals/medal-badges"

type FixtureSeries = Series & { home_team?: Team; away_team?: Team }

interface FixtureCardsProps {
  groups: FixtureRoundGroup<FixtureSeries>[]
  seasonSlug: string
  categorySlug: string
  /** Si la fecha (ronda) está desplegada. */
  isOpen: (roundId: string) => boolean
  onToggle: (roundId: string) => void
  className?: string
}

// Fixture en tarjetas, agrupado por fecha: para celular, donde la tabla de 4
// columnas corta el nombre del visitante y deja canchas y estado fuera de la
// pantalla. Los nombres van completos (envuelven, no se truncan) y enlazan a la
// página del equipo. Cada fecha se pliega para que el fixture no quede tan largo.
export function FixtureCards({ groups, seasonSlug, categorySlug, isOpen, onToggle, className }: FixtureCardsProps) {
  return (
    <div className={className}>
      {groups.map((group) => {
        const headingId = `fixture-fecha-${group.roundId}`
        const listId = `${headingId}-series`
        const open = isOpen(group.roundId)
        const doneCount = group.series.filter((s) => isSeriesDone(s.status)).length
        return (
          <section key={group.roundId} aria-labelledby={headingId} className="mt-2 first:mt-0">
            <h4 id={headingId} className="font-heading text-base font-bold text-foreground">
              <button
                type="button"
                onClick={() => onToggle(group.roundId)}
                aria-expanded={open}
                aria-controls={listId}
                className="flex min-h-11 w-full items-center justify-between gap-3 rounded-md bg-muted/50 px-3 py-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                {group.label}
                <span className="flex items-center gap-2 font-sans text-xs font-normal text-muted-foreground">
                  {doneCount}/{group.series.length} jugadas
                  <ChevronDown aria-hidden="true" className={cn("size-4 transition-transform duration-150", open && "rotate-180")} />
                </span>
              </button>
            </h4>
            {open && (
              <ul id={listId} role="list" className="mt-2 space-y-2 pb-3">
                {group.series.map((s) => (
                  <li key={s.id}>
                    <FixtureCard series={s} seasonSlug={seasonSlug} categorySlug={categorySlug} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        )
      })}
    </div>
  )
}

function TeamLine({
  team,
  teamId,
  seasonSlug,
  categorySlug,
}: {
  team?: Team
  teamId: string
  seasonSlug: string
  categorySlug: string
}) {
  return (
    <p className="flex flex-wrap items-center gap-x-1.5 font-heading text-base font-bold leading-snug text-foreground">
      {team?.active ? (
        <Link
          href={teamHref(seasonSlug, categorySlug, team.slug)}
          className="inline-flex min-h-11 items-center break-words rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {team.name}
        </Link>
      ) : (
        <span className="inline-flex min-h-11 items-center break-words">{teamId}</span>
      )}
      <TeamMedals teamId={teamId} />
    </p>
  )
}

function FixtureCard({
  series: s,
  seasonSlug,
  categorySlug,
}: {
  series: FixtureSeries
  seasonSlug: string
  categorySlug: string
}) {
  const done = isSeriesDone(s.status)
  const when = formatDate(s.scheduled_date ?? "", {
    month: "short",
    utc: true,
    time: s.scheduled_time?.slice(0, 5),
    emptyLabel: "Fecha a confirmar",
  })

  return (
    <div className="rounded-md border border-border border-l-4 border-l-primary bg-card px-4 py-2">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <TeamLine team={s.home_team} teamId={s.home_team_id} seasonSlug={seasonSlug} categorySlug={categorySlug} />
          <p className="text-xs text-muted-foreground" aria-hidden="true">vs</p>
          <TeamLine team={s.away_team} teamId={s.away_team_id} seasonSlug={seasonSlug} categorySlug={categorySlug} />
        </div>
        {done && (
          <Badge className="mt-2.5 shrink-0 bg-primary text-primary-foreground tabular-nums hover:bg-primary">
            <span className="sr-only">Resultado: </span>
            {seriesResultLabel(s)}
          </Badge>
        )}
      </div>
      {/* Una serie terminada sin día cargado no muestra "Fecha a confirmar". */}
      {(!done || s.scheduled_date) && (
        <p className="mt-1 text-sm text-muted-foreground">{when}</p>
      )}
      {/* Mismas etiquetas que la tabla de escritorio: Jugada / Por jugar (una serie
          reprogramada o con canchas cargadas y sin ganador también es "Por jugar"). */}
      <p className="pb-1 pt-1">
        {done ? (
          <Badge variant="secondary" className="bg-primary/10 text-primary">Jugada</Badge>
        ) : (
          <Badge className="bg-accent text-accent-foreground hover:bg-accent">Por jugar</Badge>
        )}
      </p>
    </div>
  )
}
