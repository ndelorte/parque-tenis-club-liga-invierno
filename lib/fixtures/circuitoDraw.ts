import { CIRCUITO_FORMAT_SPEC } from "@/lib/circuito/formatSpec"
import { generateBracket } from "@/lib/circuito/generateBracket"
import { desiredRepechajeLineCount, repechajeShape } from "@/lib/circuito/repechajePlan"
import { computeSlotUpdates, type BracketSlotMatch } from "@/lib/circuito/syncBracketSlots"
import { toConfirmIds } from "@/lib/circuito/toConfirm"
import type { ZoneTieChoice } from "@/lib/circuito/zoneTable"
import { categoryZones, zoneTies, type TieZone } from "@/lib/circuito/zoneTies"
import type { CircuitoMatchRow, CircuitoParticipantRow } from "@/lib/data/circuito/types"
import type { IdFactory } from "./ids"
import type { Random } from "./random"
import { randomScore, walkoverScore } from "./scores"

// Hasta dónde se jugó el cuadro principal: todas las rondas anteriores a
// `round` completas y `played` partidos de esa ronda. En los formatos de zona,
// la ronda 1 es la de todos los partidos de zona.
export interface DrawProgress {
  round: number
  played: number
}
export const FINISHED: DrawProgress = { round: Number.POSITIVE_INFINITY, played: 0 }

export interface DrawInput {
  year: number // de la edición: decide las reglas de las zonas
  categoryId: string
  participants: CircuitoParticipantRow[] // en orden de nivel: el primero es el mejor
  progress: DrawProgress
  createdAt: string
  random: Random
  nextId: IdFactory
  // El primer partido jugado se registra como W.O.
  withWalkover?: boolean
  // El partido siguiente (o el primero, si no hay W.O.) termina por retiro.
  withRetirement?: boolean
  // Zona de cuatro con un empate de tres en partidos, sets y games, en ese puesto.
  // `resolved`: el organizador ya eligió, en orden de nivel (desde 2027).
  zoneTie?: { place: 1 | 2; resolved?: boolean }
}

export interface Draw {
  matches: CircuitoMatchRow[]
  tieChoices: (ZoneTieChoice & { zone: TieZone })[]
}

const FAVORITE_WINS = 0.72

const toSlot = (m: CircuitoMatchRow): BracketSlotMatch => ({
  id: m.id,
  bracket: m.bracket,
  round: m.round_number,
  position: m.position,
  zone: m.zone,
  participantAId: m.participant_a_id,
  participantBId: m.participant_b_id,
  winnerId: m.winner_id,
  score: m.score,
  isWalkover: m.is_walkover,
  isRetirement: m.is_retirement,
})

// Arma y juega un cuadro con el mismo motor que el panel (armado, avance y
// repechaje): los datos de ejemplo quedan como los dejaría la carga real y
// siguen solos cualquier cambio de esas reglas.
export function buildDraw(input: DrawInput): Draw {
  const { categoryId, participants, progress, random, nextId } = input
  const seeds = participants.map((p) => ({ id: p.id, seed: p.seed }))
  const bracket = generateBracket(seeds, CIRCUITO_FORMAT_SPEC)
  const levelOf = new Map(participants.map((p, i) => [p.id, i]))
  const toConfirm = toConfirmIds(participants)
  const isElimination = bracket.format === "single_elimination"
  const finalRound = bracket.format === "round_robin_pure" ? null : bracket.rounds.length

  const row = (
    bracketType: CircuitoMatchRow["bracket"],
    round: number,
    position: number,
    slots: Partial<Pick<CircuitoMatchRow, "zone" | "participant_a_id" | "participant_b_id">> = {},
  ): CircuitoMatchRow => ({
    id: nextId("circuito_matches"),
    category_id: categoryId,
    bracket: bracketType,
    round_number: round,
    position,
    zone: null,
    participant_a_id: null,
    participant_b_id: null,
    score: null,
    winner_id: null,
    is_walkover: false,
    status: "pending",
    scheduled_date: null,
    scheduled_time: null,
    venue_id: null,
    created_at: input.createdAt,
    updated_at: input.createdAt,
    ...slots,
  })

  const main = bracket.rounds.flatMap((matches, r) =>
    matches.map((m, position) =>
      row("main", r + 1, position, {
        zone: m.group,
        participant_a_id: m.participantA?.id ?? null,
        participant_b_id: m.participantB?.id ?? null,
      }),
    ),
  )
  let repechaje: CircuitoMatchRow[] = []
  let tieChoices: Draw["tieChoices"] = []

  const applySlots = () => {
    const rows = new Map([...main, ...repechaje].map((m) => [m.id, m]))
    for (;;) {
      const updates = computeSlotUpdates(bracket.format, seeds, [...rows.values()].map(toSlot), toConfirm, {
        year: input.year,
        tieChoices,
      })
      if (updates.length === 0) return
      for (const u of updates) {
        Object.assign(rows.get(u.matchId)!, { participant_a_id: u.participantAId, participant_b_id: u.participantBId })
      }
    }
  }

  const settle = () => {
    applySlots()
    if (!isElimination) return
    const shape = repechajeShape(desiredRepechajeLineCount([...main, ...repechaje].map(toSlot), toConfirm))
    if (shape.reduce((a, b) => a + b, 0) === repechaje.length) return
    repechaje = shape.flatMap((count, r) => Array.from({ length: count }, (_, position) => row("repechaje", r + 1, position)))
    applySlots()
  }

  let walkoverPending = !!input.withWalkover
  let retirementPending = !!input.withRetirement
  const play = (m: CircuitoMatchRow) => {
    const a = levelOf.get(m.participant_a_id!)!
    const b = levelOf.get(m.participant_b_id!)!
    let winnerIsA = random() < FAVORITE_WINS === a < b
    const isFinal = m.bracket === "main" && m.round_number === finalRound
    let score = randomScore(random, winnerIsA, isFinal)

    if (input.zoneTie && m.round_number === 1) {
      // Los tres empatados se ganan en ronda, todos por el mismo marcador.
      const first = input.zoneTie.place - 1
      const [top, low] = [Math.min(a, b), Math.max(a, b)]
      winnerIsA = (top === first && low === first + 2 ? low : top) === a
      score = winnerIsA ? "6-4 6-4" : "4-6 4-6"
    } else if (walkoverPending) {
      walkoverPending = false
      m.is_walkover = true
      score = walkoverScore(winnerIsA)
    } else if (retirementPending) {
      // El que se retiró había ganado el primer set; el segundo quedó cortado.
      retirementPending = false
      m.is_retirement = true
      score = winnerIsA ? "4-6 3-1" : "6-4 1-3"
    }
    m.winner_id = winnerIsA ? m.participant_a_id : m.participant_b_id
    m.score = score
    m.status = m.is_walkover ? "walkover" : "played"
  }

  const playRound = (rows: CircuitoMatchRow[], round: number, limit: number) => {
    const canPlay = (id: string | null) => id !== null && !toConfirm.has(id)
    rows
      .filter((m) => m.round_number === round && canPlay(m.participant_a_id) && canPlay(m.participant_b_id))
      .slice(0, limit)
      .forEach(play)
    if (input.zoneTie?.resolved && round === 1) {
      tieChoices = zoneTies(categoryZones(bracket.format, main, { year: input.year, tieChoices })).map(({ zone, tie }) => ({
        zone,
        tiedIds: tie.ids,
        pickedIds: [...tie.ids].sort((x, y) => levelOf.get(x)! - levelOf.get(y)!).slice(0, tie.places.length),
      }))
    }
    settle()
  }

  settle()
  for (let r = 1; r <= bracket.rounds.length && r <= progress.round; r++) {
    playRound(main, r, r < progress.round ? Number.POSITIVE_INFINITY : progress.played)
  }

  // El repechaje se juega entero en un torneo terminado; en uno en juego, su
  // primera ronda cuando el principal ya pasó la segunda.
  const repechajeRounds = progress === FINISHED ? Number.POSITIVE_INFINITY : progress.round > 2 ? 1 : 0
  for (let r = 1; r <= repechajeRounds && repechaje.some((m) => m.round_number === r); r++) {
    playRound(repechaje, r, Number.POSITIVE_INFINITY)
  }

  return { matches: [...main, ...repechaje], tieChoices }
}
