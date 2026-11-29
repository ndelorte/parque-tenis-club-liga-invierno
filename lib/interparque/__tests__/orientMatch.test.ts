import { describe, it, expect } from "vitest"
import { orientMatch } from "../orientMatch"

const base = { player_a_id: "A", player_b_id: "B", points_a: 1, points_b: 15 }

describe("orientMatch", () => {
  it("gana A: queda igual", () => {
    expect(orientMatch({ ...base, winner_player_id: "A", score: "6-1 6-0" })).toEqual({
      left: { playerId: "A", points: 1 },
      right: { playerId: "B", points: 15 },
      score: "6-1 6-0",
      hasWinner: true,
    })
  })

  it("gana B: B a la izquierda con sus puntos y el score girado (caso Morilla / Romero)", () => {
    const r = orientMatch({ ...base, winner_player_id: "B", score: "1-6 0-6" })
    expect(r.left).toEqual({ playerId: "B", points: 15 })
    expect(r.right).toEqual({ playerId: "A", points: 1 })
    expect(r.score).toBe("6-1 6-0")
  })

  it("gana B con super tie-break: también gira el tercer valor", () => {
    expect(orientMatch({ ...base, winner_player_id: "B", score: "6-2 3-6 8-10" }).score).toBe("2-6 6-3 10-8")
  })

  it("sin score o con un score que no se entiende: no inventa nada", () => {
    expect(orientMatch({ ...base, winner_player_id: "B", score: null }).score).toBe("")
    expect(orientMatch({ ...base, winner_player_id: "B", score: "W.O." }).score).toBe("W.O.")
  })

  it("sin ganador: A a la izquierda y hasWinner false", () => {
    const r = orientMatch({ ...base, winner_player_id: null, score: "6-1 6-0" })
    expect(r.left.playerId).toBe("A")
    expect(r.hasWinner).toBe(false)
  })
})
