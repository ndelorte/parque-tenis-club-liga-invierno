import { describe, expect, it } from "vitest"
import { applyLinkChanges, applyWalkovers } from "../apply"
import { planMidMasterLinks, type MidMasterRow } from "../plan"
import { planWalkovers, type WalkoverMatch } from "../walkovers"

type Row = Record<string, unknown>

// Doble de supabase: update con filtros eq/is/in sobre filas en memoria.
function fakeDb(rows: Row[]) {
  const from = () => ({
    update: (patch: Row) => {
      const filters: Array<(r: Row) => boolean> = []
      const query = {
        eq: (c: string, v: unknown) => (filters.push((r) => r[c] === v), query),
        is: (c: string, v: unknown) => (filters.push((r) => r[c] === v), query),
        in: (c: string, v: unknown[]) => (filters.push((r) => v.includes(r[c])), query),
        select: async () => {
          const hit = rows.filter((r) => filters.every((f) => f(r)))
          hit.forEach((r) => Object.assign(r, patch))
          return { data: hit.map((r) => ({ id: r.id })), error: null }
        },
      }
      return query
    },
  })
  return { from } as unknown as Parameters<typeof applyLinkChanges>[0]
}

const categories = [{ id: "s", type: "single", label: "Single" }]
const players = [{ id: "p1", displayName: "Perez Juan" }]

describe("--apply de vínculos", () => {
  const rows: MidMasterRow[] = [{ id: "a", category_id: "s", name: "Juan Perez", player_id: null, player_2_id: null }]
  const plan = () => planMidMasterLinks({ participants: rows, categories, players })

  it("es idempotente", async () => {
    const db = fakeDb(rows as unknown as Row[])
    const first = plan()
    expect(await applyLinkChanges(db, "mid_master_participants", first.changes)).toBe(1)
    expect(plan().changes).toEqual([])
    expect(await applyLinkChanges(db, "mid_master_participants", first.changes)).toBe(0)
  })

  it("no pisa un vínculo puesto entre el plan y la escritura", async () => {
    rows[0].player_id = null
    const stale = plan()
    rows[0].player_id = "otro"
    expect(await applyLinkChanges(fakeDb(rows as unknown as Row[]), "mid_master_participants", stale.changes)).toBe(0)
    expect(rows[0].player_id).toBe("otro")
  })
})

describe("--apply de WO", () => {
  it("marca en tandas, sin cambiar score ni ganador, y es idempotente", async () => {
    const matches = Array.from({ length: 150 }, (_, i) => ({
      id: String(i),
      participant_a_id: "a",
      participant_b_id: "b",
      score: "6-0 6-0",
      winner_id: "a",
      status: "played",
      is_walkover: false,
    })) as WalkoverMatch[]
    const list = matches.map((m) => ({ matchId: m.id, isWalkover: true }))
    const db = fakeDb(matches as unknown as Row[])
    const plan = planWalkovers(list, matches.map((m) => ({ ...m })))

    expect(await applyWalkovers(db, plan.toMark)).toHaveLength(150)
    expect(matches[149]).toMatchObject({ is_walkover: true, status: "walkover", score: "6-0 6-0", winner_id: "a" })
    expect(planWalkovers(list, matches).toMark).toEqual([])
    expect(await applyWalkovers(db, plan.toMark)).toEqual([])
  })
})
