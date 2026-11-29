import { describe, it, expect } from "vitest"
import { seriesHasResult } from "../seriesHasResult"

const base = { status: "scheduled", is_general_walkover: false, winner_team_id: null, walkover_winner_team_id: null, courtMatchCount: 0 }

describe("seriesHasResult", () => {
  it("una serie recién generada no tiene resultado", () => {
    expect(seriesHasResult(base)).toBe(false)
  })
  it("reprogramada o cancelada sin resultado no cuenta", () => {
    expect(seriesHasResult({ ...base, status: "rescheduled" })).toBe(false)
    expect(seriesHasResult({ ...base, status: "cancelled" })).toBe(false)
  })
  it.each(["completed", "walkover", "in_progress"])("estado %s cuenta como resultado", (status) => {
    expect(seriesHasResult({ ...base, status })).toBe(true)
  })
  it("cualquier fila de cancha cuenta", () => {
    expect(seriesHasResult({ ...base, courtMatchCount: 1 })).toBe(true)
  })
  it("WO general, ganador o ganador por WO cuentan", () => {
    expect(seriesHasResult({ ...base, is_general_walkover: true })).toBe(true)
    expect(seriesHasResult({ ...base, winner_team_id: "x" })).toBe(true)
    expect(seriesHasResult({ ...base, walkover_winner_team_id: "x" })).toBe(true)
  })
})
