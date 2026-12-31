import { readFileSync } from "node:fs"
import path from "node:path"
import { CIRCUITO_FORMAT_SPEC } from "@/lib/circuito/formatSpec"
import { generateBracket, selectDrawRule } from "@/lib/circuito/generateBracket"
import type { BracketSlotMatch } from "@/lib/circuito/syncBracketSlots"
import { emptyRepechaje, participants, play, sync, toRows } from "@/lib/circuito/__tests__/bracketTestUtils"
import type { MonthlyCategory, MonthlyTournament } from "../awards"
import type { CoinAwards, CoinConcept, CoinMovement, CoinRule, NewCoinMovement } from "../types"

export const MIGRATION = readFileSync(path.resolve(__dirname, "../../../supabase/migrations/038_parque_coin.sql"), "utf8")

// Las reglas que carga la 038, leídas del SQL: los valores están solo ahí. Los totales que
// esperan los tests salen de reglas-parque-coin.md, escritos a mano.
export const RULES: CoinRule[] = [...MIGRATION.matchAll(/\('(\w+)',\s+(\d+),\s+'(\d{4}-\d\d-\d\d)'\)/g)].map(
  ([, concept, coins, validFrom], i) => ({ id: i + 1, concept: concept as CoinConcept, coins: Number(coins), validFrom }),
)

/** Total por jugador. */
export function totals({ awards }: CoinAwards): Record<string, number> {
  const out: Record<string, number> = {}
  for (const a of awards) out[a.playerId] = (out[a.playerId] ?? 0) + a.amount
  return out
}

/** Una categoría mensual de `n` inscriptos: p1 a pn, cada uno con la ficha `<prefix>1` a `<prefix>n`. */
export class Draw {
  rows: BracketSlotMatch[]
  readonly walkovers = new Set<string>()
  private readonly ps
  private readonly format

  constructor(readonly n: number, readonly id = "cat", readonly players: (i: number) => [string | null, string | null] = (i) => [`j${i}`, null]) {
    this.ps = participants(n)
    this.format = selectDrawRule(n, CIRCUITO_FORMAT_SPEC)!.format
    const main = toRows(generateBracket(this.ps, CIRCUITO_FORMAT_SPEC), "main")
    this.rows = this.sync(this.format === "single_elimination" ? [...main, ...emptyRepechaje(main)] : main)
  }

  private sync(rows: BracketSlotMatch[]) {
    return sync(this.format, this.ps, rows, { year: 2027, tieChoices: [] })
  }

  /** Gana `winner` su partido pendiente (contra `rival`, si se dice). */
  win(winner: string, { rival = winner, walkover = false, bracket = "main" as "main" | "repechaje" } = {}): this {
    const match = this.rows
      .filter((m) => m.bracket === bracket && !m.winnerId && m.participantAId && m.participantBId)
      .sort((a, b) => a.round - b.round)
      .find((m) => [winner, rival].every((id) => id === m.participantAId || id === m.participantBId))
    if (!match) throw new Error(`${winner} no tiene un partido pendiente`)
    if (walkover) this.walkovers.add(match.id)
    this.rows = this.sync(play(this.rows, match.id, winner))
    return this
  }

  /** Juega lo que falta del cuadro; gana siempre el de número más bajo. */
  finish(bracket: "main" | "repechaje" = "main"): this {
    for (;;) {
      const next = this.rows
        .filter((m) => m.bracket === bracket && !m.winnerId && m.participantAId && m.participantBId)
        .sort((a, b) => a.round - b.round)[0]
      if (!next) return this
      const [a, b] = [next.participantAId!, next.participantBId!]
      this.win(Number(a.slice(1)) < Number(b.slice(1)) ? a : b, { rival: Number(a.slice(1)) < Number(b.slice(1)) ? b : a, bracket })
    }
  }

  category(): MonthlyCategory {
    return {
      id: this.id,
      drawSize: this.n,
      tieChoices: [],
      participants: this.ps.map((p, i) => {
        const [player_id, player_2_id] = this.players(i + 1)
        return { id: p.id, category_id: this.id, player_id, player_2_id, display_name: p.id, seed: p.seed }
      }),
      matches: this.rows.map((m) => ({
        id: m.id,
        category_id: this.id,
        bracket: m.bracket,
        round_number: m.round,
        position: m.position,
        zone: m.zone,
        participant_a_id: m.participantAId,
        participant_b_id: m.participantBId,
        winner_id: m.winnerId,
        score: m.score,
        status: m.winnerId ? "played" : "pending",
        is_walkover: this.walkovers.has(m.id),
      })),
    }
  }
}

export const tournament = (month: number, draws: Draw[], over: Partial<MonthlyTournament> = {}): MonthlyTournament => ({
  year: 2027,
  month,
  categories: draws.map((d) => d.category()),
  hasUnreadCategories: false,
  ...over,
})

type Row = Omit<CoinMovement, "recordedPlayerId">

/**
 * Un libro en memoria que respeta lo mismo que la base: clave única, y una sola corrección por
 * movimiento y en su misma ficha.
 */
export class Ledger {
  private readonly rows: Row[] = []
  /** Fichas unidas, de la vieja a la vigente. */
  readonly redirects = new Map<string, string>()

  /** Como lo lee lib/data/parque-coin: a nombre de la ficha vigente. */
  get movements(): CoinMovement[] {
    return this.rows.map((r) => ({ ...r, playerId: this.redirects.get(r.playerId) ?? r.playerId, recordedPlayerId: r.playerId }))
  }

  add(rows: (NewCoinMovement | Omit<Row, "id">)[]): this {
    for (const row of rows) {
      const key = (m: Omit<Row, "id">) => [m.playerId, m.reason, m.reference, m.revision].join("|")
      if (this.rows.some((m) => key(m) === key(row))) throw new Error(`Repetido: ${key(row)}`)
      if (row.reversesId !== null) {
        if (this.rows.some((m) => m.reversesId === row.reversesId)) throw new Error("Corregido dos veces")
        if (this.rows.find((m) => m.id === row.reversesId)?.playerId !== row.playerId) throw new Error("Corregido en otra ficha")
      }
      this.rows.push({ ...row, id: this.rows.length + 1 })
    }
    return this
  }

  /** Un ingreso a mano o ganado, un canje (en negativo) o un ajuste. */
  put(day: string, amount: number, reason: CoinMovement["reason"], reference: string, over: Partial<Row> = {}): CoinMovement {
    this.add([{
      playerId: "j1", amount, reason, reference, revision: 1, ruleId: null, reversesId: null,
      creditedAt: `${day}T15:00:00Z`, expiresOn: amount > 0 ? `${Number(day.slice(0, 4)) + 1}${day.slice(4)}` : null, detail: null, createdBy: null,
      ...over,
    }])
    return this.movements.at(-1)!
  }
}
