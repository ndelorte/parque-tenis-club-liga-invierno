import { describe, expect, it } from "vitest"
import { estimateRankingImpact, planWalkovers, revertCsv, type WalkoverMatch } from "../walkovers"

const match = (id: string, extra: Partial<WalkoverMatch> = {}): WalkoverMatch => ({
  id,
  category_id: "c",
  bracket: "main",
  round_number: 1,
  position: 0,
  zone: null,
  participant_a_id: "a",
  participant_b_id: "b",
  score: "6-0 6-0",
  winner_id: "a",
  status: "played",
  is_walkover: false,
  ...extra,
})
const yes = (matchId: string) => ({ matchId, isWalkover: true })

describe("planWalkovers", () => {
  it("marca 6-0 6-0 y 0-6 0-6, normalizando espacios", () => {
    const plan = planWalkovers([yes("1"), yes("2")], [match("1", { score: " 6-0  6-0 " }), match("2", { score: "0-6 0-6", winner_id: "b" })])
    expect(plan.toMark.map((m) => m.id)).toEqual(["1", "2"])
    expect(plan.skipped).toEqual([])
  })

  it.each([
    ["no existe", undefined, /no existe/],
    ["ya es WO", match("1", { is_walkover: true }), /ya está marcado/],
    ["otro marcador", match("1", { score: "6-1 6-0" }), /ya no coincide/],
    ["sin marcador", match("1", { score: null }), /ya no coincide/],
    ["sin ganador", match("1", { winner_id: null }), /no tiene ganador/],
    ["ganador incoherente", match("1", { winner_id: "b" }), /no coincide con el marcador/],
  ])("saltea: %s", (_, row, reason) => {
    const plan = planWalkovers([yes("1")], row ? [row] : [])
    expect(plan.toMark).toEqual([])
    expect(plan.skipped[0].reason).toMatch(reason)
  })

  it("no procesa las filas con N", () => {
    expect(planWalkovers([{ matchId: "1", isWalkover: false }], [match("1")])).toEqual({ toMark: [], skipped: [], notRequested: 1 })
  })
})

describe("estimateRankingImpact", () => {
  it("marcar WO no mueve puntos", () => {
    const matches = [match("1")]
    const category = {
      id: "c",
      drawSize: 8,
      month: 1,
      editionSlug: "x",
      participants: [
        { id: "a", player_id: "pa", player_2_id: null, seed: null },
        { id: "b", player_id: "pb", player_2_id: null, seed: null },
      ],
      matches,
    }
    expect(estimateRankingImpact([category], matches)).toEqual([])
  })
})

describe("revertCsv", () => {
  it("guarda el estado anterior", () => {
    expect(revertCsv([match("1")])).toBe("id,score,is_walkover,status,winner_id\n1,6-0 6-0,false,played,a\n")
  })
})
