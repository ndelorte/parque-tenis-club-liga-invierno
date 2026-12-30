import { beforeEach, describe, expect, it, vi } from "vitest"
import { CIRCUITO_FORMAT_SPEC } from "@/lib/circuito/formatSpec"
import { generateBracket, selectDrawRule } from "@/lib/circuito/generateBracket"
import { computeSlotUpdates, type BracketSlotMatch } from "@/lib/circuito/syncBracketSlots"
import { createMemoryClient } from "@/lib/fixtures/memoryClient"

// S3 y S4: lo que se guarda (ranking.ts) y lo que se calcula para el Ranking y la
// Carrera (ranking12Months.ts) son los mismos puntos, después de cada resultado.

const db = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, unknown>[]> }))
const from = (table: string) => createMemoryClient(db.tables).from(table)
vi.mock("@/lib/supabase/public", () => ({ createPublicClient: () => ({ from }) }))
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from }) }))

import { computeCircuitRankingForCategory } from "../ranking"
import { getCategoryTournaments } from "../ranking12Months"

const MONTH = 3
let matches: BracketSlotMatch[] = []
let walkovers = new Set<string>()

function draw(n: number, year: number) {
  const participants = Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, seed: i + 1 }))
  const format = selectDrawRule(n, CIRCUITO_FORMAT_SPEC)!.format
  walkovers = new Set()
  matches = generateBracket(participants, CIRCUITO_FORMAT_SPEC).rounds.flatMap((round, r) =>
    round.map((m, position) => ({
      id: `m${r + 1}-${position}`,
      bracket: "main" as const,
      round: r + 1,
      position,
      zone: m.group,
      participantAId: m.participantA?.id ?? null,
      participantBId: m.participantB?.id ?? null,
      winnerId: null,
      score: null,
    })),
  )
  const sync = () => {
    for (const u of computeSlotUpdates(format, participants, matches))
      Object.assign(matches.find((m) => m.id === u.matchId)!, { participantAId: u.participantAId, participantBId: u.participantBId })
    db.tables = {
      circuito_editions: [{ id: "e", name: "Marzo", slug: `circuito-${year}-03`, year, month: MONTH }],
      circuito_categories: [{ id: "c", slug: "segunda", edition_id: "e", draw_size: n }],
      circuito_participants: participants.map((p) => ({ ...p, category_id: "c", player_id: `j${p.id.slice(1)}`, player_2_id: null })),
      circuito_matches: matches.map((m) => ({
        id: m.id,
        category_id: "c",
        bracket: m.bracket,
        round_number: m.round,
        position: m.position,
        zone: m.zone,
        participant_a_id: m.participantAId,
        participant_b_id: m.participantBId,
        winner_id: m.winnerId,
        score: m.score,
        is_walkover: walkovers.has(m.id),
      })),
      circuito_ranking_points: db.tables.circuito_ranking_points ?? [],
      players: participants.map((p) => ({ id: `j${p.id.slice(1)}`, display_name: p.id })),
    }
  }
  sync()
  return {
    // Gana el mejor preclasificado el próximo partido; false si no queda ninguno.
    next(walkover = false): boolean {
      const match = matches.filter((m) => m.participantAId && m.participantBId && !m.winnerId).sort((a, b) => a.round - b.round)[0]
      if (!match) return false
      const aWins = Number(match.participantAId!.slice(1)) < Number(match.participantBId!.slice(1))
      Object.assign(match, { winnerId: aWins ? match.participantAId : match.participantBId, score: aWins ? "6-0 6-0" : "0-6 0-6" })
      if (walkover) walkovers.add(match.id)
      sync()
      return true
    },
  }
}

// Guarda como lo hace el panel después de un resultado, y lee lo calculado.
async function savedAndCalculated(year: number) {
  const { pointsByPlayer } = (await computeCircuitRankingForCategory("c"))!
  db.tables.circuito_ranking_points = [...pointsByPlayer].map(([player_id, points]) => ({
    id: `r-${player_id}`, category_id: "c", edition_id: "e", player_id, points,
  }))
  const [tournament] = await getCategoryTournaments("segunda", { year, month: MONTH })
  const sorted = (entries: Iterable<[string, number]>) => Object.fromEntries([...entries].sort())
  return { saved: sorted(pointsByPlayer), calculated: sorted(tournament.points.map((p) => [p.playerId, p.points])), tournament }
}

beforeEach(() => {
  db.tables = {}
})

describe("puntos guardados y calculados de 2027", () => {
  it.each([4, 5, 6, 7, 8, 12])("%i inscriptos: iguales después de cada resultado, con W.O. en el medio", async (n) => {
    for (const everyOther of [false, true]) {
      const t = draw(n, 2027)
      for (let i = 0; t.next(everyOther && i % 2 === 0); i++) {
        const { saved, calculated } = await savedAndCalculated(2027)
        expect(saved, `partido ${i + 1}`).toEqual(calculated)
      }
      const { saved, tournament } = await savedAndCalculated(2027)
      expect(tournament.progress).toBe("finished")
      expect(saved.j1).toBe(1000)
    }
  })

  it("el ausente de primera ronda no tiene fila guardada; el que ganó, recién cuando juega", async () => {
    const t = draw(8, 2027)
    t.next(true)
    expect((await savedAndCalculated(2027)).saved).toEqual({})
    while (t.next());
    const { saved } = await savedAndCalculated(2027)
    expect(saved).toMatchObject({ j1: 1000 })
    expect(saved).not.toHaveProperty("j8")
  })

  it("en 2026 el ausente conserva los puntos de esa ronda", async () => {
    const t = draw(8, 2026)
    t.next(true)
    expect((await savedAndCalculated(2026)).saved).toEqual({ j8: 200 })
  })
})
