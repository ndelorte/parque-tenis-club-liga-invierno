import { describe, it, expect } from "vitest"
import { sortZoneMatches } from "../sortZoneMatches"
import type { MmMatch } from "../types"

const m = (id: string, status: MmMatch["status"], scheduledDate?: string, scheduledTime?: string): MmMatch => ({
  id,
  participantAId: "a",
  participantBId: "b",
  status,
  scheduledDate,
  scheduledTime,
})
const ids = (list: MmMatch[]) => list.map((x) => x.id)

describe("sortZoneMatches", () => {
  it("el caso real: 24/11, 25/11 jugados y 3/12, 30/11, 27/11, 1/12 pendientes", () => {
    const zone = [
      m("a", "played", "2026-11-24"),
      m("b", "played", "2026-11-25"),
      m("c", "scheduled", "2026-12-03"),
      m("d", "scheduled", "2026-11-30"),
      m("e", "scheduled", "2026-11-27"),
      m("f", "scheduled", "2026-12-01"),
    ]
    expect(ids(sortZoneMatches(zone))).toEqual(["e", "d", "f", "c", "a", "b"])
  })

  it("dentro del mismo día ordena por hora; sin hora va después", () => {
    const zone = [m("tarde", "scheduled", "2026-11-30", "18:00"), m("sinhora", "scheduled", "2026-11-30"), m("temprano", "scheduled", "2026-11-30", "09:30")]
    expect(ids(sortZoneMatches(zone))).toEqual(["temprano", "tarde", "sinhora"])
  })

  it("los pendientes sin fecha van al final de los pendientes y antes de lo jugado", () => {
    const zone = [m("jugado", "walkover", "2026-11-20"), m("sinfecha", "pending"), m("proximo", "scheduled", "2026-12-02")]
    expect(ids(sortZoneMatches(zone))).toEqual(["proximo", "sinfecha", "jugado"])
  })

  it("conserva el orden original si empatan y no modifica el arreglo recibido", () => {
    const zone = [m("x", "pending"), m("y", "pending")]
    const copy = [...zone]
    expect(ids(sortZoneMatches(zone))).toEqual(["x", "y"])
    expect(zone).toEqual(copy)
  })
})
