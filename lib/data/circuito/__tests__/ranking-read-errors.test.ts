/* eslint-disable @typescript-eslint/no-explicit-any -- base de datos simulada mínima, solo para este test */
import { describe, it, expect, vi, beforeEach } from "vitest"

const state = vi.hoisted(() => ({ failOn: null as string | null, writes: [] as string[] }))

vi.mock("@/lib/supabase/public", () => ({ createPublicClient: () => ({}) }))
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      const result = () => {
        if (state.failOn === table) return { data: null, error: { message: `falla ${table}` } }
        const data: Record<string, any> = {
          circuito_categories: { draw_size: 4, edition_id: "e1" },
          circuito_editions: { month: 3, slug: "circuito-2026-03" },
          circuito_participants: [{ id: "p1", seed: 1, player_id: "j1", player_2_id: null }],
          circuito_matches: [],
        }
        return { data: data[table] ?? null, error: null }
      }
      const api: any = {
        select: () => api,
        eq: () => api,
        maybeSingle: () => Promise.resolve(result()),
        delete: () => (state.writes.push(`delete ${table}`), api),
        upsert: () => (state.writes.push(`upsert ${table}`), Promise.resolve({ error: null })),
        not: () => api,
        then: (res: any, rej: any) => Promise.resolve(result()).then(res, rej),
      }
      return api
    },
  }),
}))

import { recalculateAndPersistCircuitRanking } from "../ranking"

beforeEach(() => {
  state.failOn = null
  state.writes = []
})

describe("recalculateAndPersistCircuitRanking con lecturas fallidas (COR-05)", () => {
  it.each(["circuito_categories", "circuito_editions", "circuito_participants", "circuito_matches"])(
    "si falla la lectura de %s lanza y no escribe ni borra nada",
    async (table) => {
      state.failOn = table
      await expect(recalculateAndPersistCircuitRanking("c1")).rejects.toThrow(`falla ${table}`)
      expect(state.writes).toEqual([])
    },
  )
})
