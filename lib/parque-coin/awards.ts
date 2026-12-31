// Cuántas monedas le corresponden a cada jugador por lo que jugó, con los resultados tal
// como están cargados (product/reglas-parque-coin.md). Puro. Qué falta acreditar o corregir lo
// dice reconcile.ts.
//
// Quien llama pasa solo lo que leyó completo; lo que no pudo leer, no lo evalúa: así nadie
// pierde monedas por una lectura que falló.
//
// Vale la regla vigente el día del hecho: el 1 del mes en los torneos (provisorio, OQ-90).

import { awardsPoints, type AmericanoKind, type AmericanoStep } from "@/lib/circuito/americanos"
import { CIRCUITO_CALENDAR_2027 } from "@/lib/circuito/calendar2027"
import { categoryStatus } from "@/lib/circuito/categoryStatus"
import { CIRCUITO_FORMAT_SPEC } from "@/lib/circuito/formatSpec"
import { selectDrawRule } from "@/lib/circuito/generateBracket"
import { attendanceUnder2027Rules } from "@/lib/circuito/tournamentLivePoints"
import { buildZoneTable, decidedPlaces, type ZoneRules, type ZoneTieChoice } from "@/lib/circuito/zoneTable"
import type { MasterKind } from "@/lib/final-master/kinds"
import { editionLastSunday, type EditionDates } from "@/lib/interparque/editions"
import { circuitoRondas, type CircuitoMatchInput, type CircuitoParticipantInput } from "@/lib/players/history/adapters/circuito"
import type { AwardReason, CoinAward, CoinAwards, CoinConcept, CoinMovement, CoinRule } from "./types"

/** Cuenta lo jugado desde el Australia Open 2027 (M6). */
export const COINS_FROM = "2027-01-01"

/** El valor vigente ese día. Sin regla lanza: seguir daría a entender que no corresponde nada. */
export function ruleOn(rules: readonly CoinRule[], concept: CoinConcept, day: string): CoinRule {
  const inForce = rules
    .filter((r) => r.concept === concept && r.validFrom <= day)
    .reduce<CoinRule | null>((last, r) => (!last || r.validFrom > last.validFrom ? r : last), null)
  if (!inForce) throw new Error(`Parque Coin: no hay una regla "${concept}" vigente el ${day}.`)
  return inForce
}

function awardsWith(rules: readonly CoinRule[]) {
  const awards: CoinAward[] = []
  /** Una vez por jugador, aunque figure en dos inscripciones de la misma categoría. */
  const give = (players: Iterable<string>, reason: AwardReason, concept: CoinConcept, reference: string, day: string) => {
    const { id: ruleId, coins } = ruleOn(rules, concept, day)
    if (coins === 0) return
    for (const playerId of new Set(players)) awards.push({ playerId, amount: coins, reason, reference, ruleId })
  }
  return { awards, give }
}

interface Entry {
  id: string
  player_id?: string | null
  player_2_id?: string | null
}

/** Los jugadores con ficha de esos inscriptos: en dobles, los dos. */
function playersOf(entries: readonly Entry[], ids: ReadonlySet<string | null>): string[] {
  return entries
    .filter((e) => ids.has(e.id))
    .flatMap((e) => [e.player_id, e.player_2_id])
    .filter((id): id is string => !!id)
}

const without = (players: string[], others: string[]) => players.filter((id) => !others.includes(id))

// ── Torneos mensuales ────────────────────────────────────────────────────────

export interface MonthlyCategory {
  id: string
  drawSize: number | null
  participants: CircuitoParticipantInput[]
  matches: CircuitoMatchInput[]
  tieChoices: ZoneTieChoice[] // empates de zona que resolvió el organizador
}

export interface MonthlyTournament {
  year: number
  month: number
  categories: MonthlyCategory[]
}

const MAX_STREAK = 5
const STREAK_CONCEPTS: Record<number, CoinConcept> = { 2: "streak_2", 3: "streak_3", 4: "streak_4", 5: "streak_5" }

/**
 * Torneos mensuales (M2, M3, M4, M10, M11, M13). Tienen que estar todos los que hay desde enero
 * de 2027: la racha de un mes depende de los anteriores.
 *
 * Una categoría se acredita al terminar. Cada una jugada da lo mismo y la racha va aparte, una
 * vez por mes y por la diferencia: así no importa cuál terminó primero ni cuál es "la de la
 * racha".
 *
 * Una que ya se acreditó y dejó de estar terminada (se reabrió para corregir un resultado o se
 * deshizo su cuadro) queda como estaba hasta que vuelva a terminar. Para eso hace falta
 * `ledger`: quién la había cobrado, que en la racha sigue contando.
 */
export function monthlyAwards(
  tournaments: readonly MonthlyTournament[],
  rules: readonly CoinRule[],
  ledger: readonly CoinMovement[],
): CoinAwards {
  const { awards, give } = awardsWith(rules)
  const evaluated: string[] = []
  const months = new Map<string, { players: Set<string>; settled: boolean }>()

  for (const { year, month, categories } of tournaments) {
    const monthKey = `${year}-${String(month).padStart(2, "0")}`
    const day = `${monthKey}-01`
    if (day < COINS_FROM) continue
    const ofMonth = months.get(monthKey) ?? { players: new Set(), settled: true }
    let anyDrawn = false

    for (const category of categories) {
      const reference = `circuito-categoria:${category.id}`
      const outcome = monthlyOutcome(category, year, month)
      if (!outcome.finished) {
        const credited = creditedPlayers(ledger, reference)
        const drawn = category.matches.some((m) => m.bracket === "main")
        for (const id of credited) ofMonth.players.add(id)
        if (drawn && credited.length === 0) ofMonth.settled = false
        anyDrawn ||= drawn || credited.length > 0
        continue
      }
      const { played, champion, runnerUp, repechageWinner } = outcome
      evaluated.push(reference)
      give(played, "play", "monthly_play", reference, day)
      give(champion, "podium", "monthly_champion", reference, day)
      give(without(runnerUp, champion), "podium", "monthly_runner_up", reference, day)
      give(repechageWinner, "repechage", "monthly_repechage", reference, day)
      for (const id of played) ofMonth.players.add(id)
      anyDrawn = true
    }
    ofMonth.settled &&= anyDrawn
    months.set(monthKey, ofMonth)
  }

  const streaks = new Map<string, number>()
  for (const [monthKey, { players, settled }] of [...months].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const reference = `circuito-mes:${monthKey}`
    evaluated.push(reference)
    // Corta solo un mes terminado: en uno en juego, o sin torneo, todavía no se sabe.
    if (settled) for (const id of streaks.keys()) if (!players.has(id)) streaks.delete(id)
    for (const id of players) {
      const streak = Math.min((streaks.get(id) ?? 0) + 1, MAX_STREAK)
      streaks.set(id, streak)
      if (streak > 1) give([id], "streak", STREAK_CONCEPTS[streak], reference, `${monthKey}-01`)
    }
  }
  return { awards, evaluated }
}

/** Quiénes tienen acreditado haber jugado esa categoría. */
function creditedPlayers(ledger: readonly CoinMovement[], reference: string): string[] {
  const reversed = new Set(ledger.map((m) => m.reversesId))
  return ledger.filter((m) => m.reason === "play" && m.reference === reference && !reversed.has(m.id)).map((m) => m.playerId)
}

// Quién jugó sale del criterio del Ranking (S3); el podio y el repechaje, del que usa el
// historial de jugador.
function monthlyOutcome({ drawSize, participants, matches, tieChoices }: MonthlyCategory, year: number, month: number) {
  const zones = { year, tieChoices }
  const { played, noShows } = attendanceUnder2027Rules({ year, month, drawSize, participants, matches, tieChoices })
  const { campeonId, finalistaId, campeonRepechajeId } = circuitoRondas(drawSize, matches, participants, zones)
  const runnerUpId = finalistaId ?? (campeonId && isSingleZone(drawSize) ? secondOfZone(matches, zones) : null)
  // Faltar al primer partido quita todas las monedas de la categoría, también las del
  // repechaje (M4). No haber entrado nunca a la cancha, tampoco en la final, quita las de jugar
  // y el podio (M12, M13).
  const players = (ids: (string | null)[]) => playersOf(participants, new Set(ids.filter((id) => id && !noShows.has(id))))
  const ifPlayed = (id: string | null) => (id && played.has(id) ? id : null)

  return {
    played: players([...played]),
    champion: players([ifPlayed(campeonId)]),
    runnerUp: players([ifPlayed(runnerUpId)]),
    repechageWinner: players([campeonRepechajeId]),
    finished: categoryStatus(drawSize ?? 0, matches, {}, zones).kind === "finished",
  }
}

const isSingleZone = (drawSize: number | null) =>
  selectDrawRule(drawSize ?? 0, CIRCUITO_FORMAT_SPEC)?.format === "round_robin_pure"

// Con 5 inscriptos no hay final y el 2.º de la tabla es el subcampeón
// (reglas-circuito-del-parque.md, "Formato del torneo").
function secondOfZone(matches: CircuitoMatchInput[], zones: ZoneRules): string | null {
  const main = matches.filter((m) => m.bracket === "main")
  const ids = new Set(main.flatMap((m) => [m.participant_a_id, m.participant_b_id]).filter((id): id is string => !!id))
  return decidedPlaces(buildZoneTable([...ids], main, zones))[1]
}

// ── Mid Master y Final Master ────────────────────────────────────────────────

export interface MasterCategory {
  id: string
  kind: MasterKind
  year: number
  published: boolean // la edición no está en borrador
  participants: { id: string; player_id?: string | null; player_2_id?: string | null }[]
  matches: {
    phase: string // "group" | "semifinal" | "final"
    participant_1_id: string | null
    participant_2_id: string | null
    winner_participant_id: string | null
    status: string
    is_walkover?: boolean // ausente sin la migración 025
  }[]
}

const masterDay = (kind: MasterKind, year: number) => {
  const { month } = CIRCUITO_CALENDAR_2027.find((t) => t.kind === `${kind}_master`)!
  return `${year}-${String(month).padStart(2, "0")}-01`
}

/**
 * Mid Master y Final Master (M2, M11, M13, M14): por categoría jugada, sin racha, más el podio. Se
 * acredita con la final jugada: una categoría sin terminar no se toca. En borrador no da nada.
 */
export function masterAwards(categories: readonly MasterCategory[], rules: readonly CoinRule[]): CoinAwards {
  const { awards, give } = awardsWith(rules)
  const evaluated: string[] = []
  for (const { id, kind, year, published, participants, matches } of categories) {
    const day = masterDay(kind, year)
    if (day < COINS_FROM) continue
    const reference = `master-categoria:${id}`
    if (!published) {
      evaluated.push(reference)
      continue
    }

    const decided = matches.flatMap((m) => {
      const [a, b, winner] = [m.participant_1_id, m.participant_2_id, m.winner_participant_id]
      if (!a || !b || (winner !== a && winner !== b)) return []
      return [{ winner, loser: winner === a ? b : a, isFinal: m.phase === "final", walkover: m.is_walkover === true || m.status === "walkover" }]
    })
    const final = decided.find((m) => m.isFinal)
    if (!final) continue
    evaluated.push(reference)
    // Juega quien jugó al menos un partido, aunque haya faltado a otro (M13). Quien no jugó
    // ninguno no cobra nada, tampoco el podio (M14).
    const played = new Set(decided.filter((m) => !m.walkover).flatMap((m) => [m.winner, m.loser]))
    const ifPlayed = (participantId: string) => playersOf(participants, new Set(played.has(participantId) ? [participantId] : []))
    const champion = ifPlayed(final.winner)
    give(playersOf(participants, played), "play", "master_play", reference, day)
    give(champion, "podium", "master_champion", reference, day)
    give(without(ifPlayed(final.loser), champion), "podium", "master_runner_up", reference, day)
  }
  return { awards, evaluated }
}

// ── Americanos ───────────────────────────────────────────────────────────────

export interface AmericanoCategory {
  id: string
  date: string // "AAAA-MM-DD"
  kind: AmericanoKind
  published: boolean // con los resultados publicados
  results: { player_id: string; step: AmericanoStep }[]
}

/** Americanos (M2, M11, M12): por categoría jugada más el podio. No tocan la racha. */
export function americanoAwards(categories: readonly AmericanoCategory[], rules: readonly CoinRule[]): CoinAwards {
  const { awards, give } = awardsWith(rules)
  const evaluated: string[] = []
  for (const { id, date, kind, published, results } of categories) {
    if (date < COINS_FROM) continue
    const reference = `americano-categoria:${id}`
    evaluated.push(reference)
    if (!published || !awardsPoints(kind)) continue
    const on = (step: AmericanoStep) => results.filter((r) => r.step === step).map((r) => r.player_id)
    give(results.map((r) => r.player_id), "play", "americano_play", reference, date)
    give(on("champion"), "podium", "americano_champion", reference, date)
    give(on("runner_up"), "podium", "americano_runner_up", reference, date)
  }
  return { awards, evaluated }
}

// ── Interparque ──────────────────────────────────────────────────────────────

export interface InterparqueResults {
  editions: ({ id: string } & EditionDates)[]
  players: { id: string; edition_id: string; player_id?: string | null; is_champion: boolean }[]
  matches: {
    id: string
    edition_id: string
    match_date: string | null
    status: string
    player_a_id: string
    player_b_id: string
    winner_player_id: string | null
    is_walkover: boolean // la marca del panel (migración 039): del marcador no se puede deducir (OQ-56)
  }[]
}

const MATCH_REFERENCE = "interparque-partido:"

/**
 * Interparque (M2, M11, M13): por partido ganado, no por W.O., y al campeón. Solo las ediciones
 * que empiezan en 2027 o después: una de 2026 no da nada aunque termine en 2027. El partido se
 * acredita al cargar el resultado y el campeón al marcarlo (M14).
 *
 * El panel borra partidos. Uno que ya no existe no aparece en la lectura, así que se busca en el
 * libro: si está acreditado y no está entre los partidos, se evalúa y no le corresponde nada.
 * `ledger` es el libro entero, leído antes que los partidos: al revés, uno cargado y acreditado
 * entre las dos lecturas parecería borrado.
 */
export function interparqueAwards(
  { editions, players, matches }: InterparqueResults,
  rules: readonly CoinRule[],
  ledger: readonly CoinMovement[],
): CoinAwards {
  const { awards, give } = awardsWith(rules)
  const existing = new Set(matches.map((m) => MATCH_REFERENCE + m.id))
  const credited = new Set(ledger.map((m) => m.reference).filter((r) => r.startsWith(MATCH_REFERENCE)))
  const evaluated = [...credited].filter((r) => !existing.has(r))

  for (const edition of editions) {
    const counts = edition.start_date >= COINS_FROM
    for (const m of matches.filter((m) => m.edition_id === edition.id)) {
      const reference = MATCH_REFERENCE + m.id
      evaluated.push(reference)
      const won = m.status === "completed" && (m.winner_player_id === m.player_a_id || m.winner_player_id === m.player_b_id)
      if (!counts || !won || m.is_walkover) continue
      // La regla de la fecha del partido. Sin fecha, o con una anterior a la edición (un error de
      // tipeo), la del inicio.
      const day = m.match_date && m.match_date > edition.start_date ? m.match_date : edition.start_date
      give(playersOf(players, new Set([m.winner_player_id])), "interparque_win", "interparque_win", reference, day)
    }

    const reference = `interparque-edicion:${edition.id}`
    evaluated.push(reference)
    if (!counts) continue
    const champions = players.filter((p) => p.edition_id === edition.id && p.is_champion)
    give(playersOf(champions, new Set(champions.map((p) => p.id))), "interparque_champion", "interparque_champion", reference, editionLastSunday(edition))
  }
  return { awards, evaluated }
}

/** Cuántos jugadores no tienen ficha, y por eso no cobran, en cada edición que da monedas. */
export function interparqueWithoutProfile({ editions, players }: Pick<InterparqueResults, "editions" | "players">): { editionId: string; players: number }[] {
  return editions
    .filter((e) => e.start_date >= COINS_FROM)
    .map((e) => ({ editionId: e.id, players: players.filter((p) => p.edition_id === e.id && !p.player_id).length }))
    .filter((e) => e.players > 0)
}
