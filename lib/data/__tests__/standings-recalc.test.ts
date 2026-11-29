/* eslint-disable @typescript-eslint/no-explicit-any -- base de datos simulada mínima, solo para este test */
import { describe, it, expect, vi, beforeEach } from "vitest"

type Row = Record<string, any>
const state = vi.hoisted(() => ({
  tables: {} as Record<string, Row[]>,
  failOn: null as string | null,
  upserts: [] as Row[][],
  deletes: [] as Array<{ filters: string[] }>,
}))

vi.mock("@/lib/supabase/public", () => ({ createPublicClient: () => ({}) }))
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      let op: "select" | "delete" | "upsert" = "select"
      const filters: Array<(r: Row) => boolean> = []
      const described: string[] = []
      const run = () => {
        if (state.failOn === table) return { data: null, error: { message: `falla ${table}` } }
        if (op === "delete") {
          state.deletes.push({ filters: described })
          state.tables[table] = state.tables[table].filter((r) => !filters.every((f) => f(r)))
          return { data: null, error: null }
        }
        return { data: state.tables[table].filter((r) => filters.every((f) => f(r))), error: null }
      }
      const api: any = {
        select: () => api,
        upsert: (rows: Row[]) => {
          op = "upsert"
          state.upserts.push(rows)
          for (const row of rows) {
            const at = state.tables[table].findIndex((r) => r.team_id === row.team_id && r.category_id === row.category_id)
            if (at >= 0) state.tables[table][at] = row
            else state.tables[table].push(row)
          }
          return Promise.resolve({ data: null, error: null })
        },
        delete: () => ((op = "delete"), api),
        eq: (c: string, v: any) => (filters.push((r) => r[c] === v), described.push(`${c}=${v}`), api),
        in: (c: string, v: any[]) => (filters.push((r) => v.includes(r[c])), api),
        not: (c: string, _o: string, v: string) => {
          const ids = v.slice(1, -1).split(",")
          filters.push((r) => !ids.includes(r[c]))
          described.push(`${c} not in ${v}`)
          return api
        },
        then: (res: any, rej: any) => Promise.resolve(run()).then(res, rej),
      }
      return api
    },
  }),
}))

import { recalculateAndPersistStandings } from "../standings"

const CAT = "cat-1"
const team = (id: string, active = true) => ({ id, name: id, slug: id, category_id: CAT, captain_name: null, active })

beforeEach(() => {
  state.failOn = null
  state.upserts = []
  state.deletes = []
  state.tables = {
    teams: [team("a"), team("b")],
    rounds: [{ id: "r1", category_id: CAT, phase: "regular" }],
    series: [],
    court_matches: [],
    standings_snapshot: [],
  }
})

describe("recalculateAndPersistStandings", () => {
  it.each(["teams", "rounds", "series"])("si falla la lectura de %s lanza y no escribe la tabla", async (table) => {
    state.tables.series = [
      { id: "s1", round_id: "r1", category_id: CAT, home_team_id: "a", away_team_id: "b", status: "completed", is_general_walkover: false, walkover_winner_team_id: null, winner_team_id: "a" },
    ]
    state.tables.standings_snapshot = [{ category_id: CAT, team_id: "a", points: 3 }]
    state.failOn = table
    await expect(recalculateAndPersistStandings(CAT)).rejects.toThrow(`falla ${table}`)
    expect(state.upserts).toHaveLength(0)
    expect(state.tables.standings_snapshot).toHaveLength(1)
  })

  it("si falla la lectura de court_matches lanza y no escribe", async () => {
    state.tables.series = [
      { id: "s1", round_id: "r1", category_id: CAT, home_team_id: "a", away_team_id: "b", status: "completed", is_general_walkover: false, walkover_winner_team_id: null, winner_team_id: "a" },
    ]
    state.failOn = "court_matches"
    await expect(recalculateAndPersistStandings(CAT)).rejects.toThrow("falla court_matches")
    expect(state.upserts).toHaveLength(0)
  })

  it("borra la fila de un equipo dado de baja y conserva las de los equipos activos", async () => {
    state.tables.teams = [team("a"), team("b"), team("c", false)]
    state.tables.standings_snapshot = [
      { category_id: CAT, team_id: "a", points: 0 },
      { category_id: CAT, team_id: "c", points: 9 },
      { category_id: "otra", team_id: "z", points: 9 },
    ]
    await recalculateAndPersistStandings(CAT)
    const ids = state.tables.standings_snapshot.map((r) => `${r.category_id}/${r.team_id}`).sort()
    expect(ids).toEqual([`${CAT}/a`, `${CAT}/b`, "otra/z"])
  })

  it("sin equipos activos limpia el snapshot de la categoría", async () => {
    state.tables.teams = [team("a", false)]
    state.tables.standings_snapshot = [{ category_id: CAT, team_id: "a", points: 3 }]
    await recalculateAndPersistStandings(CAT)
    expect(state.tables.standings_snapshot).toHaveLength(0)
  })

  it("sin fechas regulares no toca el snapshot (puede ser una edición cargada solo con su tabla)", async () => {
    state.tables.rounds = []
    state.tables.standings_snapshot = [
      { category_id: CAT, team_id: "a", points: 3 },
      { category_id: "otra", team_id: "z", points: 9 },
    ]
    await recalculateAndPersistStandings(CAT)
    expect(state.tables.standings_snapshot.map((r) => `${r.category_id}/${r.team_id}`)).toEqual([`${CAT}/a`, "otra/z"])
  })
})
