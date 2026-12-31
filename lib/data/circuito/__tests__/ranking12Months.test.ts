import { beforeEach, describe, expect, it, vi } from "vitest"
import { buildTwelveMonthRanking } from "@/lib/circuito/ranking12Months"
import { createMemoryClient, type FixtureRow } from "@/lib/fixtures/memoryClient"

const db = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, unknown>[]>, failOn: "" }))
// El cliente en memoria es de solo lectura: cualquier escritura lanza.
vi.mock("@/lib/supabase/public", () => ({
  createPublicClient: () => ({
    from(table: string) {
      const query = createMemoryClient(db.tables).from(table)
      if (table === db.failOn) query.then = (ok) => Promise.resolve({ data: null, error: { code: "", message: "sin conexión" }, count: null }).then(ok)
      return query
    },
  }),
}))

import { getCategoryScores, getCategoryTournaments } from "../ranking12Months"

const TODAY = { year: 2027, month: 3, day: 10 }
const PLUS_50 = "caballeros-mas50-primera-single"

// Categoría con cuadro de 8: `played` partidos de primera ronda, gana siempre el A.
function addCategory(id: string, slug: string, year: number, month: number, saved: Record<string, number>, played: number | null) {
  const { circuito_editions, circuito_categories, circuito_participants, circuito_matches, circuito_ranking_points } = db.tables
  const edition = `e-${year}-${month}`
  if (!circuito_editions.some((e) => e.id === edition))
    circuito_editions.push({ id: edition, name: `Torneo ${year}-${month}`, year, month })
  circuito_categories.push({ id, slug, edition_id: edition, draw_size: played === null ? null : 8 })
  for (const [player_id, points] of Object.entries(saved))
    circuito_ranking_points.push({ id: `${id}-${player_id}`, category_id: id, edition_id: edition, player_id, points })
  if (played === null) return
  for (let i = 1; i <= 8; i++)
    circuito_participants.push({ id: `${id}-p${i}`, category_id: id, player_id: `j${i}`, player_2_id: null })
  const match = (round: number, position: number, a: string | null, b: string | null, winner: string | null): FixtureRow => ({
    id: `${id}-m${round}-${position}`,
    category_id: id,
    bracket: "main",
    round_number: round,
    position,
    zone: null,
    participant_a_id: a,
    participant_b_id: b,
    winner_id: winner,
    score: winner && "6-4 6-4",
    is_walkover: false,
  })
  const winnerOf = (i: number) => (i < played ? `${id}-p${i * 2 + 1}` : null)
  for (let i = 0; i < 4; i++) circuito_matches.push(match(1, i, `${id}-p${i * 2 + 1}`, `${id}-p${i * 2 + 2}`, winnerOf(i)))
  for (let i = 0; i < 2; i++) circuito_matches.push(match(2, i, winnerOf(i * 2), winnerOf(i * 2 + 1), null))
  circuito_matches.push(match(3, 0, null, null, null))
}

beforeEach(() => {
  db.failOn = ""
  db.tables = {
    players: Array.from({ length: 8 }, (_, i) => ({ id: `j${i + 1}`, display_name: `Jugador ${i + 1}` })),
    circuito_editions: [],
    circuito_categories: [],
    circuito_participants: [],
    circuito_matches: [],
    circuito_ranking_points: [],
  }
})

const ranking = async (slug: string) =>
  buildTwelveMonthRanking(await getCategoryScores(slug, TODAY), TODAY).entries.map((e) => [e.playerName, e.points])

describe("getCategoryTournaments", () => {
  it("+50: junta los puntos de 2026 con los del torneo en juego, sin contar dos veces los guardados", async () => {
    addCategory("a", "caballeros-mas50-single", 2026, 3, { j1: 1000 }, null) // cae: ya se sorteó marzo de 2027
    addCategory("b", "caballeros-mas50-single", 2026, 6, { j2: 650 }, null)
    addCategory("c", PLUS_50, 2027, 3, { j2: 200 }, 1)

    // Le ganó el 1 al 2 en cuartos. Al 1, sin puntos guardados todavía, igual se lo nombra.
    expect(await ranking(PLUS_50)).toEqual([["Jugador 2", 850], ["Jugador 1", 400]])
  })

  it("+50 Segunda y las demás categorías no reciben esos puntos", async () => {
    addCategory("b", "caballeros-mas50-single", 2026, 6, { j2: 650 }, null)
    addCategory("d", "caballeros-segunda-single", 2026, 6, { j3: 1000 }, null)
    expect(await ranking("caballeros-mas50-segunda-single")).toEqual([])
    expect(await ranking("caballeros-segunda-single")).toEqual([["Jugador 3", 1000]])
  })

  it("al ascender, los puntos quedan en la categoría vieja", async () => {
    addCategory("d", "caballeros-segunda-single", 2026, 6, { j3: 1000 }, null)
    addCategory("e", "caballeros-intermedia-single", 2027, 1, { j3: 200 }, null)
    expect(await ranking("caballeros-segunda-single")).toEqual([["Jugador 3", 1000]])
    expect(await ranking("caballeros-intermedia-single")).toEqual([["Jugador 3", 200]])
  })

  it("informa cómo está cada torneo", async () => {
    addCategory("a", PLUS_50, 2026, 11, { j1: 1000 }, null)
    addCategory("b", PLUS_50, 2027, 2, {}, null)
    addCategory("c", PLUS_50, 2027, 3, {}, 0)
    const tournaments = await getCategoryTournaments(PLUS_50, TODAY)
    expect(tournaments.map((t) => [t.year, t.month, t.progress])).toEqual([
      [2026, 11, "finished"],
      [2027, 2, "not_drawn"],
      [2027, 3, "in_play"],
    ])
  })

  it.each(["circuito_categories", "circuito_ranking_points", "circuito_participants", "circuito_matches", "players"])(
    "si falla la lectura de %s lanza: no devuelve un ranking incompleto",
    async (table) => {
      addCategory("c", PLUS_50, 2027, 3, {}, 1)
      db.failOn = table
      await expect(getCategoryTournaments(PLUS_50, TODAY)).rejects.toThrow("sin conexión")
    },
  )
})
