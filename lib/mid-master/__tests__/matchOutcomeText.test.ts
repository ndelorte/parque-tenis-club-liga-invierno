import { describe, expect, it } from "vitest"
import { matchOutcomeText } from "../matchOutcomeText"

const base = { participantAId: "a", participantBId: "b" }

describe("matchOutcomeText", () => {
  it("dice quién ganó, con el score desde el lado del ganador", () => {
    expect(matchOutcomeText({ ...base, winnerId: "a", score: "6-0 5-7 7-6" }, "Ana", "Bea")).toBe("Ganó Ana a Bea, 6-0 5-7 7-6.")
    expect(matchOutcomeText({ ...base, winnerId: "b", score: "6-0 5-7 6-7" }, "Ana", "Bea")).toBe("Ganó Bea a Ana, 0-6 7-5 7-6.")
  })

  it("relata el walkover sin score", () => {
    expect(matchOutcomeText({ ...base, winnerId: "b", isWalkover: true }, "Ana", "Bea")).toBe("Ganó Bea a Ana por walkover.")
  })

  it("sin ganador cargado no inventa uno", () => {
    expect(matchOutcomeText({ ...base, score: "6-0 6-0" }, "Ana", "Bea")).toBe("Ana y Bea, 6-0 6-0.")
  })
})
