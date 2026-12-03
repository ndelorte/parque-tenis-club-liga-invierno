"use client"

import { useState } from "react"
import { Trophy } from "lucide-react"
import { formatDate } from "@/lib/utils"
import { TeamMedals } from "./medals/medal-badges"
import type { ProvisionalBracket, QuarterFinalMatchup, PlayoffSlot } from "@/lib/playoffs/types"
import type { PlayoffSeriesSimple } from "@/lib/data/playoffs"
import { matchSemifinalSeries, placementView, projectedSemifinals, quarterColumnItems, slotDisplay, slotLabel } from "@/lib/playoffs/bracketView"
import { bracketSubtitle, showTeamNames } from "@/lib/playoffs/regularPhase"
import { findSlotSchedule, resolveDisplayedSchedule, type PlayoffSlotSchedule } from "@/lib/playoffs/slotSchedule"

type ScheduledMatch = {
  homeTeamName: string
  awayTeamName: string
  homeTeamId?: string
  awayTeamId?: string
  scheduledDate?: string | null
  scheduledTime?: string | null
  status: string
}
type ThirdPlace = Partial<ScheduledMatch>

// Series de la fase "placement" ya cargadas (partidos por puesto).
export type PlacementSeries = Pick<
  PlayoffSeriesSimple,
  "home_team_id" | "away_team_id" | "scheduled_date" | "scheduled_time" | "status" | "winner_team_id"
>

interface Props {
  bracket: ProvisionalBracket
  semifinals?: ScheduledMatch[]
  final?: ScheduledMatch
  thirdPlace?: ThirdPlace
  placementSeries?: PlacementSeries[]
  // Horario de cada cruce cargado antes de conocer los rivales (migración 022).
  // Se usa solo donde el cruce todavía no tiene serie.
  slotSchedules?: PlayoffSlotSchedule[]
  // Series de semifinal cargadas, para saber qué cruce ya tiene serie.
  semifinalSeries?: PlayoffSeriesSimple[]
  // Fase regular completa: recién entonces se ven los nombres de los equipos
  // en los lugares del cuadro sin serie. Sin pasarlo (ediciones finalizadas) se ven siempre.
  teamsConfirmed?: boolean
  provisional?: boolean
}

const GRID_COLS: Record<number, string> = { 1: "", 2: "md:grid-cols-2", 3: "md:grid-cols-3" }

function dateLabel(date?: string | null, time?: string | null) {
  return formatDate(date ?? "", { weekday: false, month: "short", year: true, utc: true, time, emptyLabel: "Fecha a confirmar" })
}

function MatchCard({ label, home, away, date, time, status, winnerId, homeId, awayId, note }: {
  label: string; home: string; away: string; date?: string | null; time?: string | null
  status?: string; winnerId?: string; homeId?: string; awayId?: string; note?: string
}) {
  const played = status === "completed" || status === "walkover"
  return <li className="rounded-md border border-border bg-card p-3">
    <p className="mb-2 text-xs font-bold uppercase tracking-wide text-muted-foreground">{label}</p>
    <div className="space-y-1 font-heading text-base font-semibold">
      <p className={winnerId && homeId === winnerId ? "text-primary" : "text-foreground"}>{home}<TeamMedals teamId={homeId} />{winnerId && homeId === winnerId && <span className="ml-2 text-xs">Ganó</span>}</p>
      <p className={winnerId && awayId === winnerId ? "text-primary" : "text-foreground"}>{away}<TeamMedals teamId={awayId} />{winnerId && awayId === winnerId && <span className="ml-2 text-xs">Ganó</span>}</p>
    </div>
    <p className="mt-2 text-xs text-muted-foreground">{dateLabel(date, time)}{played ? " · Jugado" : ""}</p>
    {note && <p className="mt-2 border-t border-border pt-2 text-xs font-medium text-primary">{note}</p>}
  </li>
}

function Quarterfinal({ qf, note, slot, teamsConfirmed }: { qf: QuarterFinalMatchup; note: string; slot?: PlayoffSlotSchedule; teamsConfirmed: boolean }) {
  const names = showTeamNames(teamsConfirmed, !!qf.seriesId)
  const home = slotDisplay(qf.home, names)
  const away = slotDisplay(qf.away, names)
  const when = resolveDisplayedSchedule(qf.seriesId ? { scheduled_date: qf.scheduledDate, scheduled_time: qf.scheduledTime } : undefined, slot)
  return <MatchCard label="Cuartos de final" home={home.label} away={away.label} homeId={home.teamId} awayId={away.teamId} winnerId={names ? qf.winnerTeamId : undefined} date={when.date} time={when.time} status={qf.status} note={note} />
}
function Bye({ slot, note, teamsConfirmed }: { slot: PlayoffSlot; note: string; teamsConfirmed: boolean }) {
  const shown = slotDisplay(slot, teamsConfirmed)
  return <li className="rounded-md border border-primary/30 bg-primary/5 p-3"><p className="text-xs font-bold uppercase tracking-wide text-primary">Pasa directo a semifinal</p><p className="mt-2 font-heading text-base font-semibold text-foreground">{shown.label}<TeamMedals teamId={shown.teamId} /></p><p className="mt-2 text-xs text-muted-foreground">{note}</p></li>
}

function PlacementSection({ bracket, placementSeries, teamsConfirmed }: { bracket: ProvisionalBracket; placementSeries: PlacementSeries[]; teamsConfirmed: boolean }) {
  const groups = placementView(bracket, placementSeries)
  if (groups.length === 0) return null
  return <section className="mt-5" aria-labelledby="partidos-por-puesto">
    <h4 id="partidos-por-puesto" className="mb-2 font-heading text-lg font-bold">Partidos por puesto</h4>
    <p className="mb-3 text-xs text-muted-foreground">Los equipos que quedan fuera del cuadro juegan por su lugar en la tabla.</p>
    <div className="grid gap-4 sm:grid-cols-2">
      {groups.map((group) => <div key={group.fromPosition} className="min-w-0">
        {group.triangular && <div className="mb-2"><h5 className="font-heading text-base font-bold text-foreground">{group.label}</h5><p className="text-xs text-muted-foreground">Todos contra todos</p></div>}
        <ol className="space-y-3">{group.matches.map((match, index) => {
          const names = showTeamNames(teamsConfirmed, !!match.series)
          const home = slotDisplay(match.home, names)
          const away = slotDisplay(match.away, names)
          return <MatchCard
            key={`${match.home.team.id}-${match.away.team.id}`}
            label={group.triangular ? `Partido ${index + 1}` : group.label}
            home={home.label} away={away.label}
            homeId={home.teamId} awayId={away.teamId}
            date={match.series?.scheduled_date} time={match.series?.scheduled_time}
            status={match.series?.status} winnerId={names ? match.series?.winner_team_id ?? undefined : undefined} />
        })}</ol>
      </div>)}
    </div>
  </section>
}

export function PlayoffBracket({ bracket, semifinals, final, thirdPlace, placementSeries, slotSchedules, semifinalSeries, teamsConfirmed = true, provisional = true }: Props) {
  const [round, setRound] = useState(0)
  const quarterItems = quarterColumnItems(bracket, teamsConfirmed)
  const sfSeries = matchSemifinalSeries(bracket, semifinalSeries ?? [])
  const projected = projectedSemifinals(bracket, teamsConfirmed, sfSeries.map((s) => !!s))
  const finalWhen = resolveDisplayedSchedule(final, findSlotSchedule(slotSchedules, "final", 1))
  const thirdWhen = resolveDisplayedSchedule(thirdPlace, findSlotSchedule(slotSchedules, "third_place", 1))
  const columns: { key: string; label: string }[] = []
  if (bracket.quarterfinals.length > 0) columns.push({ key: "quarterfinals", label: "Cuartos" })
  if (bracket.semifinals.length > 0) columns.push({ key: "semifinals", label: "Semifinales" })
  columns.push({ key: "final", label: "Final" })
  const active = Math.min(round, columns.length - 1)
  const sectionClass = (key: string) => columns.length === 1 || columns[active].key === key ? "" : "hidden md:block"
  const directFinal = bracket.directFinal
  const directThird = bracket.directThirdPlace
  // Final y 3.er puesto directos salen de la tabla: sin serie, solo la posición hasta confirmar equipos.
  const directNames = showTeamNames(teamsConfirmed, !!final)
  const finalHome = final?.homeTeamName ?? (directFinal ? slotLabel(directFinal.home, directNames) : "Ganador semifinal 1")
  const finalAway = final?.awayTeamName ?? (directFinal ? slotLabel(directFinal.away, directNames) : "Ganador semifinal 2")
  const finalHomeId = final ? final.homeTeamId : directNames ? directFinal?.home.team.id : undefined
  const finalAwayId = final ? final.awayTeamId : directNames ? directFinal?.away.team.id : undefined
  const thirdNames = showTeamNames(teamsConfirmed, !!thirdPlace)
  const thirdFromTable = bracket.format === "two_team"
  const showThird = thirdPlace || (directThird && thirdFromTable)
  return <div>
    <div className="mb-5"><h3 className="font-heading text-2xl font-bold text-foreground">Fase Final</h3><p className="text-sm text-muted-foreground">{bracketSubtitle(provisional, teamsConfirmed)}</p></div>
    {columns.length > 1 && <div className="mb-4 flex gap-2 md:hidden" role="group" aria-label="Ronda de fase final">{columns.map((column, index) => <button key={column.key} type="button" aria-pressed={active === index} onClick={() => setRound(index)} className={active === index ? "min-h-11 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary" : "min-h-11 rounded-md border border-border bg-card px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-primary"}>{column.label}</button>)}</div>}
    <div className="max-w-full" role="region" aria-label="Cuadro de fase final">
      <div className={`grid gap-4 ${GRID_COLS[columns.length]}`}>
        {bracket.quarterfinals.length > 0 && <section className={sectionClass("quarterfinals")}><h4 className="mb-3 border-b-2 border-primary pb-2 font-heading text-lg font-bold">Cuartos</h4><ol className="space-y-3">
          {quarterItems.map((item) => item.kind === "bye"
            ? <Bye key={`bye-${item.slot.team.id}`} slot={item.slot} note={item.note} teamsConfirmed={teamsConfirmed} />
            : <Quarterfinal key={`qf-${item.qf.matchNumber}`} qf={item.qf} note={item.note} teamsConfirmed={teamsConfirmed} slot={findSlotSchedule(slotSchedules, "quarterfinal", item.qf.matchNumber)} />)}
        </ol></section>}
        {bracket.semifinals.length > 0 && <section className={sectionClass("semifinals")}><h4 className="mb-3 border-b-2 border-primary pb-2 font-heading text-lg font-bold">Semifinales</h4><ol className="space-y-3">
          {projected.map((sf, index) => {
            const when = resolveDisplayedSchedule(sfSeries[index], findSlotSchedule(slotSchedules, "semifinal", bracket.semifinals[index].matchNumber))
            return <MatchCard key={sf.key} label="Cruce proyectado" homeId={sf.homeId} awayId={sf.awayId} home={sf.homeName} away={sf.awayName} date={when.date} time={when.time} note={sf.note} />
          })}
        </ol></section>}
        <section className={sectionClass("final")}><h4 className="mb-3 border-b-2 border-primary pb-2 font-heading text-lg font-bold">Final</h4><ol><MatchCard label="Final" homeId={finalHomeId} awayId={finalAwayId} home={finalHome} away={finalAway} date={finalWhen.date} time={finalWhen.time} status={final?.status} /></ol>
          {final?.status === "completed" && <p className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-primary"><Trophy aria-hidden="true" className="size-4" /> Final disputada</p>}
        </section>
      </div>
    </div>
    {semifinals && semifinals.length > 0 && <section className="mt-5"><h4 className="mb-2 font-heading text-lg font-bold">Semifinales programadas</h4><p className="mb-3 text-xs text-muted-foreground">Partidos cargados, mostrados por separado del cuadro proyectado.</p><ol className="grid gap-3 sm:grid-cols-2">{semifinals.map((match, index) => <MatchCard key={`${match.homeTeamName}-${match.awayTeamName}-${index}`} label="Semifinal" homeId={match.homeTeamId} awayId={match.awayTeamId} home={match.homeTeamName} away={match.awayTeamName} date={match.scheduledDate} time={match.scheduledTime} status={match.status} />)}</ol></section>}
    {showThird && <section className="mt-5 max-w-sm"><h4 className="mb-2 font-heading text-lg font-bold">3.º y 4.º puesto</h4><p className="mb-2 text-xs text-muted-foreground">{thirdFromTable ? "Partido separado entre el 3.º y el 4.º de la tabla." : "Partido separado entre perdedores de semifinal."}</p><ol><MatchCard label="3.º y 4.º puesto"
      homeId={thirdPlace ? thirdPlace.homeTeamId : thirdNames ? directThird?.home.team.id : undefined} awayId={thirdPlace ? thirdPlace.awayTeamId : thirdNames ? directThird?.away.team.id : undefined}
      home={thirdPlace ? thirdPlace.homeTeamName ?? "A definir" : directThird ? slotLabel(directThird.home, thirdNames) : "A definir"}
      away={thirdPlace ? thirdPlace.awayTeamName ?? "A definir" : directThird ? slotLabel(directThird.away, thirdNames) : "A definir"}
      date={thirdWhen.date} time={thirdWhen.time} status={thirdPlace?.status} /></ol></section>}
    <PlacementSection bracket={bracket} placementSeries={placementSeries ?? []} teamsConfirmed={teamsConfirmed} />
  </div>
}
