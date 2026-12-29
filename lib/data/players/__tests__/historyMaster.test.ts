/* eslint-disable @typescript-eslint/no-explicit-any -- base de datos simulada mínima, solo para este test */
import { describe, it, expect, vi } from "vitest"

const state = vi.hoisted(() => ({ migrated: true }))
const PLAYER = "11111111-1111-4111-8111-111111111111"

vi.mock("@/lib/supabase/public", () => ({
  createPublicClient: () => ({
    from: (table: string) => {
      let columns = ""
      const tables: Record<string, any[]> = {
        mid_master_editions: [{ id: "e", slug: "mid-master-2026", name: "Mid Master", year: 2026, status: "finished" }],
        mid_master_categories: [{ id: "c", edition_id: "e", name: "Libre", type: "single" }],
        mid_master_participants: [
          { id: "a", category_id: "c", name: "Uno", player_id: PLAYER },
          { id: "b", category_id: "c", name: "Dos" },
        ],
        mid_master_matches: [
          {
            id: "m", category_id: "c", group_id: null, phase: "final", participant_1_id: "a", participant_2_id: "b",
            winner_participant_id: "a", scheduled_date: "2026-08-01", score: "6-0 6-0", status: "played",
          },
        ],
      }
      const run = () => {
        const asks = columns.includes("is_walkover")
        if (asks && !state.migrated) return { data: null, error: { code: "42703", message: "is_walkover" } }
        const rows = tables[table] ?? []
        return { data: asks ? rows.map((r) => ({ ...r, is_walkover: true })) : rows, error: null }
      }
      const api: any = {
        select: (c: string) => ((columns = c), api),
        eq: () => api,
        in: () => api,
        or: () => api,
        order: () => api,
        limit: () => api,
        range: () => api,
        then: (res: any, rej: any) => Promise.resolve(run()).then(res, rej),
      }
      return api
    },
  }),
}))

import { getPlayerHistory } from "../history"

describe("historial de Mid Master y la migración 025", () => {
  it("con la columna, el WO no figura pero da título", async () => {
    state.migrated = true
    const h = await getPlayerHistory(PLAYER)
    expect(h.partidos).toEqual([])
    expect(h.logros).toHaveLength(1)
  })

  it("sin la columna no falla y el partido cuenta como jugado", async () => {
    state.migrated = false
    const h = await getPlayerHistory(PLAYER)
    expect(h.partidos.map((p) => p.id)).toEqual(["mid-master:m"])
    expect(h.logros).toHaveLength(1)
  })
})
