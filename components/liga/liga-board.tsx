"use client"

import { Fragment, useState, useSyncExternalStore } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import {
  CalendarClock,
  ListChecks,
  Users,
  Trophy,
  Snowflake,
  Sun,
  Medal,
  ChevronRight,
  ChevronDown,
  MapPin,
  Clock,
  CheckCircle2,
  AlertCircle,
} from "lucide-react"
import type { Category, Team, StandingsRow, CourtMatch } from "@/lib/tournament/types"
import type { RoundWithSeries } from "@/lib/data/series"
import type { ProvisionalBracket, SemifinalSide } from "@/lib/playoffs/types"
import { resolveSemifinalSide } from "@/lib/playoffs/generateProvisionalBracket"
import { matchSemifinalSeries, matchView, publicPlacementView, quarterfinalDisplayOrder, slotDisplay, type SlotView } from "@/lib/playoffs/bracketView"
import { isRegularPhaseComplete, showTeamNames } from "@/lib/playoffs/regularPhase"
import { findSlotSchedule, resolveDisplayedSchedule, type PlayoffSlotSchedule } from "@/lib/playoffs/slotSchedule"
import type { PlayoffSeriesSimple } from "@/lib/data/playoffs"
import { BOARD_ANCHOR, teamHref } from "@/lib/tournament/seasonRoutes"
import { pickBoardCategory } from "@/lib/liga/boardCategory"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { cn, formatDate } from "@/lib/utils"
import type { Season } from "@/components/liga/season-theme"
import { DialogSheet } from "@/components/liga/DialogSheet"
import { TeamMedals } from "@/components/liga/medals/medal-badges"
import { FixtureCards } from "@/components/liga/FixtureCards"
import { groupRegularFixtureByRound, isSeriesDone } from "@/lib/liga/fixtureRounds"

type CategoryBundle = {
  category: Category
  standings: StandingsRow[]
  rounds: RoundWithSeries[]
  teams: Team[]
  bracket: ProvisionalBracket | null
  playoffSeries: PlayoffSeriesSimple[]
  // Horarios de cruce cargados antes de conocer los rivales (migración 022).
  slotSchedules?: PlayoffSlotSchedule[]
}

type LigaBoardProps = {
  bundles: CategoryBundle[]
  seasonSlug: string
  season: Season
}

const TEAM_TINTS = [
  "bg-primary/15 text-primary",
  "liga-board-icon-soft",
  "bg-accent/15 text-accent",
]

function dateLabel(dateStr?: string, timeStr?: string): string {
  return formatDate(dateStr ?? "", { month: "short", utc: true, time: timeStr, emptyLabel: "Fecha a confirmar" })
}

const subscribeNever = () => () => {}

export function LigaBoard({ bundles, seasonSlug, season }: LigaBoardProps) {
  const router = useRouter()
  const pathname = usePathname()
  const SeasonIcon = season === "invierno" ? Snowflake : season === "verano" ? Sun : Trophy
  // La página es ISR y no lee searchParams: la categoría de un link compartido
  // (?categoria=) se toma acá, en el navegador. En el servidor y durante la
  // hidratación vale null (primera categoría), sin desajuste con el HTML;
  // enseguida React vuelve a renderizar con la categoría de la URL. No usa
  // useSearchParams para no tener que envolver todo el tablero en Suspense
  // (su HTML inicial quedaría vacío).
  const urlCategory = useSyncExternalStore(
    subscribeNever,
    () => new URLSearchParams(window.location.search).get("categoria"),
    () => null,
  )
  const [pickedSlug, setPickedSlug] = useState<string | null>(null)
  // Fechas del fixture abiertas o cerradas a mano (por id de ronda). Las que no
  // están acá usan el valor por defecto: solo la próxima fecha abierta.
  const [roundToggles, setRoundToggles] = useState<Record<string, boolean>>({})
  const activeSlug = pickBoardCategory(pickedSlug ?? urlCategory, bundles.map((b) => b.category.slug))

  // Sincroniza la categoría elegida con ?categoria= para que el link a una
  // categoría de esta edición sea compartible (no navega, solo reemplaza la URL).
  function selectCategory(slug: string) {
    setPickedSlug(slug)
    router.replace(`${pathname}?categoria=${slug}`, { scroll: false })
  }

  const activeBundle = bundles.find((b) => b.category.slug === activeSlug) ?? bundles[0]

  if (!activeBundle) {
    return (
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
        <p className="text-sm text-muted-foreground">No hay categorías disponibles.</p>
      </section>
    )
  }

  const standings =
    activeBundle.standings.length > 0
      ? activeBundle.standings
      : activeBundle.teams.map((t, i) => ({
          team_id: t.id,
          team: t,
          played: 0,
          won: 0,
          lost: 0,
          points: 0,
          courts_won: 0,
          courts_lost: 0,
          courts_diff: 0,
          sets_won: 0,
          sets_lost: 0,
          sets_diff: 0,
          games_won: 0,
          games_lost: 0,
          games_diff: 0,
          position: i + 1,
        }))

  const allSeries = activeBundle.rounds.flatMap((r) =>
    r.series.map((s) => ({ ...s, roundName: r.name })),
  )

  const regularSeries = activeBundle.rounds
    .filter((r) => r.phase === "regular")
    .flatMap((r) => r.series.map((s) => ({ ...s, roundName: r.name })))

  const fixtureGroups = groupRegularFixtureByRound(activeBundle.rounds)
  // Por defecto queda abierta solo la primera fecha con series por jugar (o la
  // última si ya se jugó todo), para que el fixture no ocupe toda la página.
  const defaultOpenRoundId = (
    fixtureGroups.find((g) => g.series.some((s) => !isSeriesDone(s.status) && s.status !== "cancelled")) ??
    fixtureGroups[fixtureGroups.length - 1]
  )?.roundId
  const isRoundOpen = (roundId: string) => roundToggles[roundId] ?? roundId === defaultOpenRoundId
  const toggleRound = (roundId: string) =>
    setRoundToggles((prev) => ({ ...prev, [roundId]: !(prev[roundId] ?? roundId === defaultOpenRoundId) }))

  const played = allSeries
    .filter((s) => s.status === "completed" || s.status === "walkover")
    .sort((a, b) => (b.scheduled_date ?? "").localeCompare(a.scheduled_date ?? ""))

  // Próxima fecha = la ronda de la serie pendiente más cercana en el calendario,
  // solo con sus series sin terminar (incluye las que tienen canchas cargadas
  // pero todavía no tienen ganador), más las reprogramadas de otras rondas. Así una
  // serie reprogramada no deja el bloque clavado en una ronda vieja ni se listan
  // como "próximas" series ya jugadas.
  const when = (s: { scheduled_date?: string; scheduled_time?: string }) =>
    `${s.scheduled_date ?? "9999-12-31"} ${s.scheduled_time ?? ""}`
  const pendingRegular = regularSeries
    .filter((s) => s.status === "scheduled" || s.status === "in_progress" || s.status === "rescheduled")
    .sort((a, b) => when(a).localeCompare(when(b)))
  const nextRoundName =
    pendingRegular.find((s) => s.status !== "rescheduled")?.roundName ?? pendingRegular[0]?.roundName
  const nextRoundSeries = pendingRegular.filter(
    (s) => s.roundName === nextRoundName || s.status === "rescheduled",
  )

  return (
    <section id={BOARD_ANCHOR} className="liga-board scroll-mt-16" data-identity={season === "neutro" ? undefined : `liga-${season}`}>
      <div className="liga-board-content mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {/* Category selector */}
        <div className="liga-board-categories">
          <h2 className="flex items-center gap-2 font-heading text-xl font-bold text-foreground">
            <SeasonIcon className="liga-board-accent-icon size-5" aria-hidden="true" />
            Categorías
          </h2>
          <div className="liga-board-category-list mt-4 flex flex-wrap gap-2">
            {bundles.map((b) => (
              <button
                key={b.category.slug}
                type="button"
                onClick={() => selectCategory(b.category.slug)}
                aria-pressed={activeSlug === b.category.slug}
                className={cn(
                  "liga-board-category min-h-11 rounded-full px-4 py-2 text-sm font-semibold ring-1 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  activeSlug === b.category.slug
                    ? "bg-board text-board-foreground ring-board"
                    : "bg-card text-secondary-foreground ring-border",
                )}
              >
                {b.category.name}
              </button>
            ))}
          </div>
        </div>

        {/* En escritorio: tabla y equipos a la izquierda, próxima fecha a la derecha
            (ocupa las dos filas), y abajo resultados y fixture a todo el ancho. El
            orden del DOM es el del celular: equipos va al final. */}
        <div className="mt-10 grid gap-6 lg:grid-cols-3">
          {/* Standings */}
          <div className="liga-board-panel border-t-4 border-t-accent p-6 lg:col-span-2 lg:col-start-1 lg:row-start-1">
            <h3 className="mb-4 flex items-center gap-2 border-b border-border pb-3 font-heading text-lg font-bold text-foreground">
              <Trophy aria-hidden="true" className="size-5 text-accent" />
              Tabla de posiciones
            </h3>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10">#</TableHead>
                    <TableHead>Equipo</TableHead>
                    <TableHead className="text-center" title="Puntos">P</TableHead>
                    <TableHead className="text-center" title="Partidos Jugados">PJ</TableHead>
                    <TableHead className="text-center" title="Partidos Ganados">PG</TableHead>
                    <TableHead className="text-center" title="Diferencia de Parciales (canchas)">DP</TableHead>
                    <TableHead className="text-center" title="Diferencia de Sets">DS</TableHead>
                    <TableHead className="text-center" title="Diferencia de Games">DG</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {standings.map((r) => (
                    <TableRow
                      key={r.team_id}
                      className={cn(
                        r.position === 1 && "bg-accent/5",
                        r.position <= 3 && "font-medium",
                      )}
                    >
                      <TableCell>
                        <span
                          className={cn(
                            "inline-flex size-6 items-center justify-center rounded-full text-xs font-bold tabular-nums",
                            podiumClass(r.position),
                          )}
                        >
                          {r.position}
                        </span>
                      </TableCell>
                      <TableCell className="font-medium text-foreground">
                        <span className="flex flex-wrap items-center gap-x-1.5">
                          {r.position <= 3 && (
                            <Medal aria-hidden="true" className={cn("size-4", podiumIcon(r.position))} />
                          )}
                          <span>{r.team.name}</span>
                          <TeamMedals teamId={r.team_id} />
                        </span>
                      </TableCell>
                      <TableCell className="text-center tabular-nums">
                        <span className="inline-flex min-w-7 justify-center rounded-md bg-primary/10 px-1.5 py-0.5 font-bold text-primary">
                          {r.points}
                        </span>
                      </TableCell>
                      <TableCell className="text-center tabular-nums text-muted-foreground">
                        {r.played}
                      </TableCell>
                      <TableCell className="text-center tabular-nums text-muted-foreground">
                        {r.won}
                      </TableCell>
                      <TableCell className={cn("text-center tabular-nums font-medium", r.courts_diff > 0 ? "text-primary" : r.courts_diff < 0 ? "text-destructive" : "text-muted-foreground")}>
                        {r.courts_diff > 0 ? `+${r.courts_diff}` : r.courts_diff}
                      </TableCell>
                      <TableCell className={cn("text-center tabular-nums font-medium", r.sets_diff > 0 ? "text-primary" : r.sets_diff < 0 ? "text-destructive" : "text-muted-foreground")}>
                        {r.sets_diff > 0 ? `+${r.sets_diff}` : r.sets_diff}
                      </TableCell>
                      <TableCell className={cn("text-center tabular-nums font-medium", r.games_diff > 0 ? "text-primary" : r.games_diff < 0 ? "text-destructive" : "text-muted-foreground")}>
                        {r.games_diff > 0 ? `+${r.games_diff}` : r.games_diff}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              P: puntos · PJ: partidos jugados · PG: ganados · DP: dif. de parciales · DS: dif. de sets · DG: dif. de games
            </p>
          </div>

          {/* Next round */}
          <div className="liga-board-panel liga-board-accent-border border-t-4 p-6 lg:col-start-3 lg:row-span-2 lg:row-start-1 lg:self-start">
            <h3 className="mb-4 flex items-center gap-2 border-b border-border pb-3 font-heading text-lg font-bold text-foreground">
              <CalendarClock aria-hidden="true" className="liga-board-accent-icon size-5" />
              Próxima fecha
            </h3>
            <div className="space-y-3">
              {nextRoundName && (
                <Badge className="liga-board-date-badge gap-1">
                  <SeasonIcon className="size-3" aria-hidden="true" />
                  {nextRoundName}
                </Badge>
              )}
              {nextRoundSeries.length === 0 && (
                <p className="text-sm text-muted-foreground">
                  No hay series programadas por el momento.
                </p>
              )}
              {nextRoundSeries.map((s) => (
                <div
                  key={s.id}
                  className="liga-board-next-series rounded-md border border-border border-l-4 p-3"
                >
                  <div className="flex items-center justify-between gap-2 text-sm font-semibold text-foreground">
                    <span className="text-pretty">{s.home_team?.name ?? s.home_team_id}<TeamMedals teamId={s.home_team_id} /></span>
                    <span className="text-xs font-normal text-muted-foreground">vs</span>
                    <span className="text-pretty text-right">{s.away_team?.name ?? s.away_team_id}<TeamMedals teamId={s.away_team_id} /></span>
                  </div>
                  <p className="mt-1.5 text-xs text-muted-foreground">
                    {s.roundName !== nextRoundName && `${s.roundName} · `}
                    {dateLabel(s.scheduled_date, s.scheduled_time?.slice(0, 5))}
                  </p>
                </div>
              ))}
            </div>
          </div>

        {/* All results */}
        <div className="liga-board-panel border-t-4 border-t-primary p-6 lg:col-span-3 lg:row-start-3">
          <h3 className="mb-4 flex items-center gap-2 border-b border-border pb-3 font-heading text-lg font-bold text-foreground">
            <ListChecks aria-hidden="true" className="size-5 text-primary" />
            Todos los resultados
          </h3>
          <div className="space-y-3">
            {played.length === 0 && (
              <p className="text-sm text-muted-foreground">
                Todavía no hay fechas jugadas en esta categoría.
              </p>
            )}
            {played.map((s) => (
              <SeriesCard key={s.id} series={s} />
            ))}
          </div>
        </div>

        {/* Fixture */}
        <div className="liga-board-panel liga-board-accent-border border-t-4 p-6 lg:col-span-3 lg:row-start-4">
          <h3 className="mb-4 flex items-center gap-2 border-b border-border pb-3 font-heading text-lg font-bold text-foreground">
            <CalendarClock aria-hidden="true" className="liga-board-accent-icon size-5" />
            Fixture
          </h3>
          {regularSeries.length === 0 ? (
            <p className="text-sm text-muted-foreground">Sin fixture cargado.</p>
          ) : (
            <>
              {/* Celular: tarjetas por fecha; desde md, la tabla. */}
              <FixtureCards
                groups={fixtureGroups}
                seasonSlug={seasonSlug}
                categorySlug={activeBundle.category.slug}
                isOpen={isRoundOpen}
                onToggle={toggleRound}
                className="md:hidden"
              />
              <div className="hidden overflow-x-auto md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Día / Horario</TableHead>
                      <TableHead>Serie</TableHead>
                      <TableHead className="text-center">Canchas</TableHead>
                      <TableHead className="text-right">Estado</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {fixtureGroups.map((group) => {
                      const open = isRoundOpen(group.roundId)
                      const doneCount = group.series.filter((s) => isSeriesDone(s.status)).length
                      return (
                        <Fragment key={group.roundId}>
                          <TableRow className="bg-muted/50 hover:bg-muted/50">
                            <TableCell colSpan={4} className="p-0">
                              <button
                                type="button"
                                onClick={() => toggleRound(group.roundId)}
                                aria-expanded={open}
                                className="flex min-h-11 w-full items-center justify-between gap-3 px-2 py-2 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                              >
                                <span className="font-heading text-sm font-bold text-foreground">{group.label}</span>
                                <span className="flex items-center gap-2 text-xs text-muted-foreground">
                                  {doneCount}/{group.series.length} jugadas
                                  <ChevronDown aria-hidden="true" className={cn("size-4 transition-transform duration-150", open && "rotate-180")} />
                                </span>
                              </button>
                            </TableCell>
                          </TableRow>
                          {open && group.series.map((s) => {
                            const isDone = isSeriesDone(s.status)
                            return (
                              <TableRow key={s.id}>
                                <TableCell className="text-sm text-muted-foreground">
                                  {dateLabel(s.scheduled_date, s.scheduled_time?.slice(0, 5))}
                                </TableCell>
                                <TableCell className="text-sm font-medium text-foreground">
                                  {s.home_team?.name ?? s.home_team_id}<TeamMedals teamId={s.home_team_id} />{" "}
                                  <span className="text-muted-foreground">vs</span>{" "}
                                  {s.away_team?.name ?? s.away_team_id}<TeamMedals teamId={s.away_team_id} />
                                </TableCell>
                                <TableCell className="text-center text-sm font-semibold tabular-nums text-foreground">
                                  {isDone
                                    ? s.is_general_walkover
                                      ? "WO"
                                      : `${s.home_courts_won ?? 0}–${s.away_courts_won ?? 0}`
                                    : "—"}
                                </TableCell>
                                <TableCell className="text-right">
                                  {isDone ? (
                                    <Badge variant="secondary" className="bg-primary/10 text-primary">
                                      Jugada
                                    </Badge>
                                  ) : (
                                    <Badge className="bg-accent text-accent-foreground hover:bg-accent">
                                      Por jugar
                                    </Badge>
                                  )}
                                </TableCell>
                              </TableRow>
                            )
                          })}
                        </Fragment>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </div>

        {/* Teams */}
        <div className="liga-board-panel border-t-4 border-t-accent p-6 lg:col-span-2 lg:col-start-1 lg:row-start-2">
          <h3 className="mb-4 flex items-center gap-2 border-b border-border pb-3 font-heading text-lg font-bold text-foreground">
            <Users aria-hidden="true" className="size-5 text-accent" />
            Equipos participantes
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {activeBundle.teams.map((t, i) => (
              // Link "estirado": el <a> cubre la tarjeta con un ::after y las medallas
              // (botones) quedan afuera del <a>, por encima.
              <div
                key={t.id}
                className="liga-board-team-link group relative flex min-h-11 items-start gap-3 rounded-md border border-border bg-card p-4 transition-colors duration-150 has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-ring"
              >
                <span
                  className={cn(
                    "flex size-9 shrink-0 items-center justify-center rounded-full font-heading text-sm font-bold",
                    TEAM_TINTS[i % TEAM_TINTS.length],
                  )}
                >
                  {t.name.charAt(0)}
                </span>
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-x-1 font-heading font-bold text-foreground">
                    <Link
                      href={teamHref(seasonSlug, activeBundle.category.slug, t.slug)}
                      className="outline-none after:absolute after:inset-0 after:content-['']"
                    >
                      {t.name}
                    </Link>
                    <span className="relative z-10"><TeamMedals teamId={t.id} /></span>
                    <ChevronRight aria-hidden="true" className="liga-board-team-chevron size-4 shrink-0 text-muted-foreground" />
                  </p>
                  {t.captain_name && (
                    <p className="mt-1 text-sm text-muted-foreground">{t.captain_name}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        </div>

        {/* Playoff bracket */}
        {activeBundle.bracket && (
          <BracketCard
            bracket={activeBundle.bracket}
            playoffSeries={activeBundle.playoffSeries}
            slotSchedules={activeBundle.slotSchedules ?? []}
            teamsConfirmed={isRegularPhaseComplete(activeBundle.rounds)}
          />
        )}
      </div>
    </section>
  )
}

const COL_START = ["", "col-start-1", "col-start-2", "col-start-3", "col-start-4", "col-start-5"]

// Tres variantes según qué rondas tiene el formato: con cuartos (5 columnas),
// sin cuartos (semifinales y final) o solo la final.
const BOARD_GRID: Record<1 | 3 | 5, { grid: string; min: string }> = {
  5: { grid: "grid-cols-[minmax(250px,1fr)_56px_minmax(250px,1fr)_56px_minmax(250px,1fr)]", min: "min-w-[780px]" },
  3: { grid: "grid-cols-[minmax(250px,1fr)_56px_minmax(250px,1fr)]", min: "min-w-[560px]" },
  1: { grid: "grid-cols-[minmax(250px,1fr)]", min: "min-w-[250px]" },
}

function BracketCard({
  bracket,
  playoffSeries,
  slotSchedules,
  teamsConfirmed,
}: {
  bracket: ProvisionalBracket
  playoffSeries: PlayoffSeriesSimple[]
  slotSchedules: PlayoffSlotSchedule[]
  // Fase regular completa: recién entonces se ven los nombres en los lugares sin serie.
  teamsConfirmed: boolean
}) {
  const hasQuarterfinals = bracket.quarterfinals.length > 0
  const hasSemifinals = bracket.semifinals.length > 0
  const totalCols = hasQuarterfinals ? 5 : hasSemifinals ? 3 : 1
  const sfCol = hasQuarterfinals ? 3 : 1
  const finalCol = totalCols
  const layout = BOARD_GRID[totalCols]

  const allSlots = [
    ...bracket.byes,
    ...bracket.quarterfinals.flatMap((qf) => [qf.home, qf.away]),
    ...(bracket.directFinal ? [bracket.directFinal.home, bracket.directFinal.away] : []),
    ...(bracket.directThirdPlace ? [bracket.directThirdPlace.home, bracket.directThirdPlace.away] : []),
    ...bracket.placements.flatMap((g) => g.teams),
  ]
  const teamName = (id?: string) => allSlots.find((s) => s.team.id === id)?.team.name

  // "Ganador CF n": los cuartos se numeran en el orden en que aparecen, de arriba abajo.
  const cfOrder = quarterfinalDisplayOrder(bracket)
  const cfNumber = (matchNumber: number) => cfOrder.indexOf(matchNumber) + 1

  // Series de SF, Final y 3.er puesto
  const sfSeries = matchSemifinalSeries(bracket, playoffSeries.filter((s) => s.phase === "semifinal"))
  const finalSeries = playoffSeries.find((s) => s.phase === "final")
  const thirdPlaceSeries = playoffSeries.find((s) => s.phase === "third_place")
  const placementSeries = playoffSeries.filter((s) => s.phase === "placement")
  const [sf1, sf2] = sfSeries

  // Lugar de la tabla (con o sin nombre según la máscara de lib/playoffs/bracketView).
  const slotInfo = (v: SlotView): SlotInfo =>
    v.showName ? { name: v.name, id: v.teamId, seed: v.seed, known: true } : { name: v.name, known: true }

  const sideInfo = (side: SemifinalSide, hasSeries: boolean): SlotInfo => {
    if (side.kind === "team") {
      return slotInfo(slotDisplay(side.slot, showTeamNames(teamsConfirmed, hasSeries)))
    }
    const known = resolveSemifinalSide(bracket, side)
    if (known) return { name: known.team.name, id: known.team.id, known: true }
    return { name: `Ganador CF ${cfNumber(side.matchNumber)}`, known: false }
  }

  // Ganadores de SF para mostrar en Final
  const sf1WinnerName = sf1?.winner_team_id ? teamName(sf1.winner_team_id) : undefined
  const sf2WinnerName = sf2?.winner_team_id ? teamName(sf2.winner_team_id) : undefined

  // Perdedores de SF para mostrar en 3.er puesto
  const loserOf = (s?: PlayoffSeriesSimple) =>
    s?.winner_team_id ? (s.home_team_id === s.winner_team_id ? s.away_team_id : s.home_team_id) : undefined
  const sf1LoserName = teamName(loserOf(sf1))
  const sf2LoserName = teamName(loserOf(sf2))

  const direct = bracket.directFinal
  const directThird = bracket.directThirdPlace
  const showThirdPlace = direct ? !!(directThird || thirdPlaceSeries) : hasSemifinals

  // Final y 3.er puesto directos salen de la tabla: sin serie, solo la posición.
  const directFinalView = direct ? matchView(direct, teamsConfirmed, !!finalSeries) : null
  const directThirdView = directThird ? matchView(directThird, teamsConfirmed, !!thirdPlaceSeries) : null

  const finalHome: SlotInfo = directFinalView
    ? slotInfo(directFinalView.home)
    : { name: sf1WinnerName ?? "Ganador SF 1", id: sf1?.winner_team_id ?? undefined, known: !!sf1WinnerName }
  const finalAway: SlotInfo = directFinalView
    ? slotInfo(directFinalView.away)
    : { name: sf2WinnerName ?? "Ganador SF 2", id: sf2?.winner_team_id ?? undefined, known: !!sf2WinnerName }

  const thirdHome: SlotInfo = directThirdView
    ? slotInfo(directThirdView.home)
    : { name: sf1LoserName ?? "Perdedor SF 1", known: !!sf1LoserName }
  const thirdAway: SlotInfo = directThirdView
    ? slotInfo(directThirdView.away)
    : { name: sf2LoserName ?? "Perdedor SF 2", known: !!sf2LoserName }

  const rowStart = ["", "", "row-start-2", "row-start-3"]

  return (
    <div className="liga-board-panel mt-6 border-t-4 border-t-accent p-6">
      <h3 className="mb-4 flex items-center gap-2 border-b border-border pb-3 font-heading text-lg font-bold text-foreground">
        <Trophy aria-hidden="true" className="size-5 text-accent" />
        Fase Final — Cuadro provisorio
      </h3>
      <div className="-mx-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
        <div className={cn("mx-auto max-w-5xl", layout.min)}>
          {/* Bracket principal: QF → SF → Final (según el formato) */}
          <div className={cn("grid grid-rows-[auto_1fr_1fr] gap-y-5", layout.grid)}>
            {hasQuarterfinals && (
              <div className="col-start-1 row-start-1">
                <RoundLabel label="Cuartos de Final" />
              </div>
            )}
            {hasSemifinals && (
              <div className={cn("row-start-1", COL_START[sfCol])}>
                <RoundLabel label="Semifinales" />
              </div>
            )}
            <div className={cn("row-start-1", COL_START[finalCol])}>
              <RoundLabel label="Final" />
            </div>

            {bracket.semifinals.map((sf, index) => (
              <Fragment key={sf.matchNumber}>
                {hasQuarterfinals && (
                  <>
                    <div className={cn("col-start-1 flex min-h-[176px] flex-col justify-center gap-1.5", rowStart[index + 2])}>
                      {[sf.home, sf.away].map((side) =>
                        side.kind === "team" ? (
                          <ByePill key={`bye-${side.slot.team.id}`} slot={side.slot} showName={showTeamNames(teamsConfirmed, !!sfSeries[index])} />
                        ) : (
                          <QFMatchup
                            key={`qf-${side.matchNumber}`}
                            qf={bracket.quarterfinals.find((q) => q.matchNumber === side.matchNumber)!}
                            number={bracket.quarterfinals.length > 2 ? cfNumber(side.matchNumber) : undefined}
                            slot={findSlotSchedule(slotSchedules, "quarterfinal", side.matchNumber)}
                            teamsConfirmed={teamsConfirmed}
                          />
                        ),
                      )}
                    </div>
                    <BracketConnector className={cn("col-start-2", rowStart[index + 2])} />
                  </>
                )}
                <div className={cn("flex min-h-[176px] items-center", COL_START[sfCol], rowStart[index + 2])}>
                  <SFMatchup
                    label={`SF ${sf.matchNumber}`}
                    home={sideInfo(sf.home, !!sfSeries[index])}
                    away={sideInfo(sf.away, !!sfSeries[index])}
                    series={sfSeries[index]}
                    slot={findSlotSchedule(slotSchedules, "semifinal", sf.matchNumber)}
                  />
                </div>
              </Fragment>
            ))}

            {hasSemifinals && (
              <div className={cn("row-span-2 row-start-2 flex items-center", COL_START[finalCol - 1])}>
                <div className="h-px w-full border-t-2 border-dashed border-border" />
              </div>
            )}
            <div className={cn("row-span-2 row-start-2 flex items-center", COL_START[finalCol])}>
              <SFMatchup label="Final" home={finalHome} away={finalAway} series={finalSeries} slot={findSlotSchedule(slotSchedules, "final", 1)} />
            </div>
          </div>

          {/* 3.º y 4.º puesto — desconectado, alineado a la derecha */}
          {showThirdPlace && (
            <div className="mt-6 flex justify-end">
              <div className="w-[minmax(250px,1fr)] min-w-[250px] max-w-[calc(100%/3-38px)]">
                <div className="mb-2 flex items-center gap-2">
                  <Medal aria-hidden="true" className="size-3.5 text-pending" />
                  <RoundLabel label="3.º y 4.º puesto" />
                </div>
                <SFMatchup label="3.º / 4.º" home={thirdHome} away={thirdAway} series={thirdPlaceSeries} slot={findSlotSchedule(slotSchedules, "third_place", 1)} />
              </div>
            </div>
          )}
        </div>
      </div>
      <PlacementList bracket={bracket} placementSeries={placementSeries} teamsConfirmed={teamsConfirmed} />
      <p className="mt-4 text-xs text-muted-foreground">
        {teamsConfirmed
          ? "Cuadro provisorio según posiciones actuales. Se actualiza con cada resultado."
          : "Los equipos se confirman al terminar la fase regular."}
      </p>
    </div>
  )
}

// Partidos por puesto de los equipos que quedan fuera del cuadro. En un
// triangular se aclara que juegan todos contra todos; no se calculan posiciones.
function PlacementList({
  bracket,
  placementSeries,
  teamsConfirmed,
}: {
  bracket: ProvisionalBracket
  placementSeries: PlayoffSeriesSimple[]
  teamsConfirmed: boolean
}) {
  const groups = publicPlacementView(bracket, placementSeries, teamsConfirmed)
  if (groups.length === 0) return null
  return (
    <div className="mt-6 border-t border-border pt-4">
      <RoundLabel label="Partidos por puesto" />
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        {groups.map((group) => (
          <div key={group.fromPosition} className="min-w-0">
            <p className="mb-1.5 text-sm font-bold text-foreground">
              {group.label}
              {group.triangular && <span className="ml-2 text-xs font-normal text-muted-foreground">Todos contra todos</span>}
            </p>
            <ul className="space-y-1.5">
              {group.matches.map((m) => {
                const done = m.series?.status === "completed" || m.series?.status === "walkover"
                const names = m.showNames
                const winnerName = m.series?.winner_team_id
                  ? [m.home, m.away].find((slot) => slot.team.id === m.series?.winner_team_id)?.team.name
                  : undefined
                return (
                  <li key={`${m.home.team.id}-${m.away.team.id}`} className="rounded-md border border-border bg-card px-3 py-2 text-sm">
                    <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      <span className="inline-flex min-w-0 items-center gap-1 font-semibold text-foreground">
                        {names ? <SeedBadge seed={m.home.seed} small /> : null}
                        <span className="break-words">{m.homeView.name}</span>
                        <TeamMedals teamId={m.homeView.teamId} />
                      </span>
                      <span className="text-xs text-muted-foreground">vs</span>
                      <span className="inline-flex min-w-0 items-center gap-1 font-semibold text-foreground">
                        {names ? <SeedBadge seed={m.away.seed} small /> : null}
                        <span className="break-words">{m.awayView.name}</span>
                        <TeamMedals teamId={m.awayView.teamId} />
                      </span>
                    </p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                      {m.series?.scheduled_date ? (
                        <span className="tabular-nums">
                          {m.series.scheduled_date.split("-").reverse().join("/")}
                          {m.series.scheduled_time ? ` · ${m.series.scheduled_time.slice(0, 5)} hs` : ""}
                        </span>
                      ) : (
                        <span className="italic">Fecha a confirmar</span>
                      )}
                      {done && <span className="font-medium text-primary">Jugado</span>}
                      {winnerName && <span className="font-medium text-primary">Ganó {winnerName}</span>}
                    </p>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </div>
    </div>
  )
}

function BracketConnector({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center", className)}>
      <div className="h-px w-full border-t-2 border-dashed border-border" />
    </div>
  )
}

function RoundLabel({ label }: { label: string }) {
  return (
    <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">{label}</p>
  )
}

type SlotInfo = { name: string; id?: string; seed?: number; known: boolean }

function SFMatchup({
  label,
  home,
  away,
  series,
  slot,
}: {
  label: string
  home: SlotInfo
  away: SlotInfo
  series?: PlayoffSeriesSimple
  // Horario del cruce: se usa solo mientras no hay serie.
  slot?: PlayoffSlotSchedule
}) {
  const when = resolveDisplayedSchedule(series, slot)
  const isCompleted = series?.status === "completed" || series?.status === "walkover"
  const isScheduled = series?.status === "scheduled" || series?.status === "rescheduled"

  return (
    <div className={cn(
      "w-full space-y-2 rounded-md border px-4 py-3",
      isCompleted ? "border-l-4 border-l-primary border-border bg-primary/5" : "border-border bg-card",
    )}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">{label}</span>
        {isCompleted && (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
            <CheckCircle2 aria-hidden="true" className="size-3" /> Jugado
          </span>
        )}
        {isScheduled && (
          <span className="inline-flex items-center gap-1 text-xs text-pending">
            <AlertCircle aria-hidden="true" className="size-3" /> Programado
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <SFSlot slot={home} />
        <span className="text-xs text-muted-foreground">vs</span>
        <SFSlot slot={away} />
      </div>

      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Clock aria-hidden="true" className="size-3.5 shrink-0" />
        {when.date ? (
          <span className="tabular-nums">
            {when.date.split("-").reverse().join("/")}
            {when.time ? ` · ${when.time.slice(0, 5)} hs` : ""}
          </span>
        ) : (
          <span className="italic">Fecha a confirmar</span>
        )}
      </div>
    </div>
  )
}

function SFSlot({ slot }: { slot: SlotInfo }) {
  return (
    <span className={cn(
      "inline-flex items-center gap-1.5 text-sm",
      slot.known ? "font-semibold text-foreground" : "italic text-muted-foreground",
    )}>
      {slot.seed && <SeedBadge seed={slot.seed} small />}
      <span className="max-w-[130px] truncate sm:max-w-none">{slot.name}</span>
      <TeamMedals teamId={slot.id} />
    </span>
  )
}

function ByePill({ slot, showName }: { slot: ProvisionalBracket["byes"][0]; showName: boolean }) {
  const view = slotDisplay(slot, showName)
  return (
    <div className="flex items-center gap-2 rounded-md border border-border bg-secondary/40 px-3 py-2.5">
      {view.showName && <SeedBadge seed={view.seed} small />}
      <span className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground">
        {view.name}
      </span>
      <TeamMedals teamId={view.teamId} />
      <Badge className="shrink-0 bg-primary/10 text-xs text-primary hover:bg-primary/10">
        BYE → SF
      </Badge>
    </div>
  )
}

function QFMatchup({
  qf,
  number,
  slot,
  teamsConfirmed,
}: {
  qf: ProvisionalBracket["quarterfinals"][0]
  number?: number
  slot?: PlayoffSlotSchedule
  teamsConfirmed: boolean
}) {
  const isCompleted = qf.status === "completed" || qf.status === "walkover"
  const isScheduled = qf.status === "scheduled"
  const view = matchView(qf, teamsConfirmed, !!qf.seriesId)
  // Sin serie manda el horario del cruce; con serie, el de la serie.
  const when = resolveDisplayedSchedule(qf.seriesId ? { scheduled_date: qf.scheduledDate, scheduled_time: qf.scheduledTime } : undefined, slot)
  const whenText = when.date
    ? `${when.date.split("-").slice(1).reverse().join("/")}${when.time ? ` · ${when.time.slice(0, 5)} hs` : ""}`
    : null

  return (
    <div className="flex items-stretch">
      {/* Team pills */}
      <div className="flex flex-1 flex-col gap-1.5">
        <BracketTeamPill view={view.home} winnerId={qf.winnerTeamId} done={isCompleted} />
        <BracketTeamPill view={view.away} winnerId={qf.winnerTeamId} done={isCompleted} />
      </div>

      {/* Bracket "]" connector */}
      <div className="flex w-5 flex-col">
        <div className="flex-1 rounded-tr-md border-r-2 border-t-2 border-border" />
        <div className="flex-1 rounded-br-md border-r-2 border-b-2 border-border" />
      </div>

      {/* Info */}
      <div className="flex w-28 shrink-0 flex-col items-start justify-center gap-0.5 pl-2">
        <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
          Cuartos{number ? ` ${number}` : ""}
        </span>
        {isCompleted ? (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
            <CheckCircle2 aria-hidden="true" className="size-3" /> Jugado
          </span>
        ) : isScheduled ? (
          <>
            <span className="inline-flex items-center gap-1 text-xs text-pending">
              <AlertCircle aria-hidden="true" className="size-3" /> Programado
            </span>
            <span className="text-xs tabular-nums text-muted-foreground">{whenText ?? "Fecha a confirmar"}</span>
          </>
        ) : whenText ? (
          <span className="text-xs tabular-nums text-muted-foreground">{whenText}</span>
        ) : (
          <span className="text-xs italic text-muted-foreground">Por definir</span>
        )}
      </div>
    </div>
  )
}

function BracketTeamPill({ view, winnerId, done }: { view: SlotView; winnerId?: string; done: boolean }) {
  const isWinner = view.showName && winnerId === view.teamId
  return (
    <div
      className={cn(
        "flex items-center gap-2 rounded-md border px-3 py-2.5",
        isWinner
          ? "border-primary/40 bg-primary/5"
          : done
          ? "border-border bg-card opacity-50"
          : "border-border bg-card",
      )}
    >
      {view.showName && <SeedBadge seed={view.seed} small />}
      <span
        className={cn(
          "flex-1 truncate text-sm",
          isWinner ? "font-bold text-primary" : "font-medium text-foreground",
        )}
      >
        {view.name}
        {isWinner && <span className="sr-only">, ganó</span>}
      </span>
      <TeamMedals teamId={view.teamId} />
      {isWinner && <Trophy aria-hidden="true" className="size-3.5 shrink-0 text-primary" />}
    </div>
  )
}

function SeedBadge({ seed, small }: { seed: number; small?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full bg-muted font-bold tabular-nums text-muted-foreground",
        small ? "size-5 text-[10px]" : "size-6 text-xs",
      )}
    >
      {seed}°
    </span>
  )
}

function podiumClass(pos: number) {
  if (pos === 1) return "bg-board text-board-foreground"
  if (pos === 2) return "bg-walkover-soft text-walkover"
  if (pos === 3) return "bg-pending-soft text-pending"
  return "bg-secondary text-secondary-foreground"
}

function podiumIcon(pos: number) {
  if (pos === 1) return "text-primary"
  if (pos === 2) return "text-walkover"
  if (pos === 3) return "text-pending"
  return "text-muted-foreground"
}

type SeriesWithRound = {
  id: string
  home_team?: Team
  away_team?: Team
  home_team_id: string
  away_team_id: string
  home_courts_won?: number
  away_courts_won?: number
  winner_team_id?: string
  walkover_winner_team_id?: string
  is_general_walkover: boolean
  status: string
  scheduled_date?: string
  roundName: string
  court_matches: CourtMatch[]
}

function SeriesCard({ series }: { series: SeriesWithRound }) {
  // Solo se marca un ganador si la serie efectivamente tiene uno cargado
  // (evita pintar al "visitante" como ganador por default cuando no hay
  // resultado todavía).
  const hasWinner = Boolean(series.winner_team_id || series.walkover_winner_team_id)
  const homeWon = hasWinner && (
    series.winner_team_id === series.home_team_id ||
    series.walkover_winner_team_id === series.home_team_id
  )
  const awayWon = hasWinner && (
    series.winner_team_id === series.away_team_id ||
    series.walkover_winner_team_id === series.away_team_id
  )

  const homeName = series.home_team?.name ?? series.home_team_id
  const awayName = series.away_team?.name ?? series.away_team_id
  const scoreLabel = series.is_general_walkover
    ? "WO"
    : `${series.home_courts_won ?? 0}–${series.away_courts_won ?? 0}`
  const sortedCourts = [...series.court_matches].sort((a, b) => a.court_number - b.court_number)

  return (
    <DialogSheet
      triggerClassName="liga-board-series-button flex min-h-11 w-full items-center gap-3 overflow-hidden rounded-md border border-border border-l-4 border-l-primary bg-card px-4 py-3 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      title={`${homeName} ${scoreLabel} ${awayName}`}
      stretchedLabel={`Ver canchas: ${homeName} ${scoreLabel} ${awayName}`}
      description={`${series.roundName} · Detalle de canchas`}
      trigger={
        <>
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
            <ListChecks aria-hidden="true" className="size-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-heading text-sm font-bold text-foreground">
              <span className={cn(homeWon && "text-primary")}>{homeName}{homeWon && <span className="sr-only">, ganó</span>}</span><TeamMedals teamId={series.home_team_id} />{" "}
              <span className="text-muted-foreground">vs</span>{" "}
              <span className={cn(awayWon && "text-primary")}>{awayName}{awayWon && <span className="sr-only">, ganó</span>}</span><TeamMedals teamId={series.away_team_id} />
            </span>
            <span className="block text-xs text-muted-foreground">
              {series.roundName} · {dateLabel(series.scheduled_date)}
            </span>
          </span>
          <Badge className="bg-primary text-primary-foreground hover:bg-primary tabular-nums">{scoreLabel}</Badge>
        </>
      }
    >
      {sortedCourts.length > 0 ? (
        <div className="space-y-2">
          {sortedCourts.map((cm) => (
            <CourtRow key={cm.id} court={cm} />
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">Sin detalle de canchas.</p>
      )}
    </DialogSheet>
  )
}

function CourtRow({ court }: { court: CourtMatch }) {
  return (
    <div className="rounded-md border border-border bg-card p-3">
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          <MapPin aria-hidden="true" className="size-3.5 text-accent" />
          Cancha {court.court_number}
        </span>
        {court.is_court_walkover && (
          <Badge className="bg-accent text-accent-foreground hover:bg-accent">W.O.</Badge>
        )}
      </div>
      <div className="mt-2 grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-xs">
        <div>
          {court.home_player_1 && (
            <p className="truncate font-medium text-foreground">{court.home_player_1.display_name}</p>
          )}
          {court.home_player_2 && (
            <p className="truncate font-medium text-foreground">{court.home_player_2.display_name}</p>
          )}
        </div>
        <span className="font-heading text-sm font-bold tabular-nums text-foreground">
          {court.score ?? "—"}
        </span>
        <div className="text-right">
          {court.away_player_1 && (
            <p className="truncate font-medium text-foreground">{court.away_player_1.display_name}</p>
          )}
          {court.away_player_2 && (
            <p className="truncate font-medium text-foreground">{court.away_player_2.display_name}</p>
          )}
        </div>
      </div>
    </div>
  )
}
