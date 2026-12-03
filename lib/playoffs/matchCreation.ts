// Decisión del club (2026-12-03): un partido de fase final nuevo solo se crea
// cuando (1) terminó la fase regular, (2) la tabla de posiciones está completa
// y (3) los dos equipos del cruce ya se conocen y son los que da el cuadro.
// Antes el panel solo avisaba. Lógica pura: la usan el panel
// (components/admin/playoff-manager.tsx, que no muestra la opción de crear) y
// el servidor (app/actions/admin.ts, que rechaza la creación).
//
// Reprogramar o cargar el resultado de una serie que YA existe no pasa por acá,
// y el horario del cruce (playoff_slot_schedules) tampoco.

import type { PlacementMode, PlayoffFormat, ProvisionalBracket } from "./types"
import type { StandingsRow } from "@/lib/tournament/types"
import { buildAdminBracket, adminSemifinalSeries, seriesOutcome, type AdminSeriesLike } from "./adminBracket"
import { resolveSemifinalSide } from "./generateProvisionalBracket"
import { isRegularPhaseComplete } from "./regularPhase"

export type MatchCreationPhase = "quarterfinal" | "semifinal" | "final" | "third_place" | "placement"

export const BLOCK_REGULAR_PHASE = "Este partido se puede crear cuando termine la fase regular."
export const BLOCK_TABLE =
  "Este partido se puede crear cuando la tabla de posiciones esté completa. Si la fase regular ya terminó, recalculá la tabla desde Resultados (botón «Recalcular tabla»)."
export const BLOCK_PREVIOUS_ROUND = "Este partido se puede crear cuando estén los resultados de la ronda anterior."
export const BLOCK_NOT_IN_BRACKET = "Los equipos no son los que le corresponden a este cruce del cuadro."

// null si se puede crear; si no, el motivo para el admin (en orden de prioridad).
export function creationBlockReason(params: {
  regularPhaseComplete: boolean
  tableComplete: boolean
  teamsKnown: boolean
}): string | null {
  if (!params.regularPhaseComplete) return BLOCK_REGULAR_PHASE
  if (!params.tableComplete) return BLOCK_TABLE
  if (!params.teamsKnown) return BLOCK_PREVIOUS_ROUND
  return null
}

export type StandingInput = { teamId: string; teamName: string; position: number }

export function standingsToRows(standings: ReadonlyArray<StandingInput>): StandingsRow[] {
  return standings.map((s) => ({
    team_id: s.teamId,
    team: { id: s.teamId, name: s.teamName, slug: "", category_id: "", active: true },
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
    position: s.position,
  }))
}

// Condición pura (la usan el panel, el servidor y la página pública de categoría).
export function isTableComplete(tableTeamIds: ReadonlyArray<string>, activeTeamIds: ReadonlyArray<string>): boolean {
  const active = new Set(activeTeamIds)
  const table = new Set(tableTeamIds)
  return (
    activeTeamIds.length > 0 &&
    tableTeamIds.length === activeTeamIds.length &&
    table.size === active.size &&
    [...table].every((id) => active.has(id))
  )
}

// Tabla completa: las filas son exactamente los equipos activos (ni de más ni de
// menos). Si no, el cuadro sale con los equipos en el orden en que vienen
// (alfabético) y no sirve para crear.
export function bracketStandings(
  standings: ReadonlyArray<StandingInput>,
  teams: ReadonlyArray<{ id: string; name: string }>,
): { rows: StandingsRow[]; tableComplete: boolean } {
  const tableComplete = isTableComplete(
    standings.map((s) => s.teamId),
    teams.map((t) => t.id),
  )
  const effective: StandingInput[] = tableComplete
    ? [...standings]
    : teams.map((t, i) => ({ teamId: t.id, teamName: t.name, position: i + 1 }))
  return { rows: standingsToRows(effective), tableComplete }
}

type Pair = readonly [string, string]
const samePair = (a: Pair, home: string, away: string) =>
  (a[0] === home && a[1] === away) || (a[0] === away && a[1] === home)

// "match": el par es el de algún cruce de la fase. "pending": todavía hay
// cruces cuyos equipos no se conocen (falta un resultado anterior) y el par no
// es de los ya conocidos. "mismatch": todos los cruces están definidos y el par
// no es ninguno. Local/visitante no importan.
export type MatchupStatus = "match" | "pending" | "mismatch"

export function findBracketMatchup(
  bracket: ProvisionalBracket,
  series: AdminSeriesLike[],
  phase: MatchCreationPhase,
  homeTeamId: string,
  awayTeamId: string,
): MatchupStatus {
  // Cada cruce de la fase: su par si ya se conoce, null si no.
  let expected: Array<Pair | null>
  switch (phase) {
    case "quarterfinal":
      expected = bracket.quarterfinals.map((q) => [q.home.team.id, q.away.team.id] as const)
      break
    case "semifinal":
      expected = bracket.semifinals.map((sf) => {
        const h = resolveSemifinalSide(bracket, sf.home)
        const a = resolveSemifinalSide(bracket, sf.away)
        return h && a ? ([h.team.id, a.team.id] as const) : null
      })
      break
    case "final":
    case "third_place": {
      if (phase === "final" && bracket.directFinal) {
        expected = [[bracket.directFinal.home.team.id, bracket.directFinal.away.team.id] as const]
      } else if (phase === "third_place" && bracket.directThirdPlace) {
        expected = [[bracket.directThirdPlace.home.team.id, bracket.directThirdPlace.away.team.id] as const]
      } else if (phase === "third_place" && bracket.format === "two_team") {
        // Final directa con menos de 4 equipos: no hay 3.er puesto.
        expected = []
      } else {
        const [sf1, sf2] = adminSemifinalSeries(bracket, series).map(seriesOutcome)
        const a = phase === "final" ? sf1?.winner : sf1?.loser
        const b = phase === "final" ? sf2?.winner : sf2?.loser
        expected = [a && b ? ([a.id, b.id] as const) : null]
      }
      break
    }
    case "placement":
      expected = bracket.placements.flatMap((g) => g.matches.map((m) => [m.home.team.id, m.away.team.id] as const))
      break
  }
  if (expected.some((p) => p && samePair(p, homeTeamId, awayTeamId))) return "match"
  return expected.some((p) => p === null) ? "pending" : "mismatch"
}

// Motivo de bloqueo de un partido nuevo: el mismo en el panel y en el servidor.
export function matchBlockReason(params: {
  regularPhaseComplete: boolean
  tableComplete: boolean
  status: MatchupStatus
}): string | null {
  return (
    creationBlockReason({
      regularPhaseComplete: params.regularPhaseComplete,
      tableComplete: params.tableComplete,
      teamsKnown: params.status !== "pending",
    }) ?? (params.status === "mismatch" ? BLOCK_NOT_IN_BRACKET : null)
  )
}

// Lo que hace falta leer del servidor para decidir (o lo que ya tiene el panel).
export type CreationContext = {
  // Todas las rondas de la categoría (regulares y de fase final) con sus series.
  rounds: ReadonlyArray<{
    phase: string
    series: ReadonlyArray<{
      id: string
      status: string
      home_team_id: string
      away_team_id: string
      winner_team_id: string | null
    }>
  }>
  // Equipos activos y filas de la tabla de posiciones.
  teams: ReadonlyArray<{ id: string; name: string }>
  standings: ReadonlyArray<StandingInput>
  playoffFormat: PlayoffFormat | null
  placementMode: PlacementMode
}

// Series de fase final como las usa el cuadro del panel.
export function playoffSeriesOf(ctx: CreationContext): AdminSeriesLike[] {
  const nameOf = new Map(ctx.teams.map((t) => [t.id, t.name]))
  const ref = (id: string) => ({ id, name: nameOf.get(id) ?? "" })
  return ctx.rounds
    .filter((r) => r.phase !== "regular")
    .flatMap((r) =>
      r.series.map((s) => ({
        id: s.id,
        phase: r.phase,
        homeTeam: ref(s.home_team_id),
        awayTeam: ref(s.away_team_id),
        status: s.status,
        winnerTeamId: s.winner_team_id,
      })),
    )
}

// null si el partido nuevo se puede crear; si no, el motivo. Misma regla que el panel.
export function evaluateMatchCreation(
  ctx: CreationContext,
  phase: MatchCreationPhase,
  homeTeamId: string,
  awayTeamId: string,
): string | null {
  const regularPhaseComplete = isRegularPhaseComplete(ctx.rounds)
  const { rows, tableComplete } = bracketStandings(ctx.standings, ctx.teams)
  const built = buildAdminBracket(rows, playoffSeriesOf(ctx), {
    format: ctx.playoffFormat,
    placementMode: ctx.placementMode,
  })
  const status: MatchupStatus =
    "bracket" in built ? findBracketMatchup(built.bracket, playoffSeriesOf(ctx), phase, homeTeamId, awayTeamId) : "pending"
  return matchBlockReason({ regularPhaseComplete, tableComplete, status })
}
