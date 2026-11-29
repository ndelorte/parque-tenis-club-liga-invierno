import { describe, it, expect } from "vitest"
import { sortSeriesBySchedule } from "../sortSeriesBySchedule"

const s = (id: string, round: number, date?: string | null) => ({
  id,
  scheduled_date: date,
  round: { round_number: round },
})

describe("sortSeriesBySchedule", () => {
  it("todo sin día: por número de fecha", () => {
    const sorted = sortSeriesBySchedule([s("c", 3), s("a", 1), s("b", 2, null)])
    expect(sorted.map((x) => x.id)).toEqual(["a", "b", "c"])
  })

  it("con día va primero, por día; sin día al final por número de fecha", () => {
    const sorted = sortSeriesBySchedule([s("x", 1), s("late", 2, "2026-12-20"), s("early", 5, "2026-12-01"), s("y", 4)])
    expect(sorted.map((x) => x.id)).toEqual(["early", "late", "x", "y"])
  })

  it("mismo día: por número de fecha", () => {
    const sorted = sortSeriesBySchedule([s("b", 2, "2026-12-01"), s("a", 1, "2026-12-01")])
    expect(sorted.map((x) => x.id)).toEqual(["a", "b"])
  })

  it("no modifica la lista original", () => {
    const list = [s("b", 2), s("a", 1)]
    sortSeriesBySchedule(list)
    expect(list.map((x) => x.id)).toEqual(["b", "a"])
  })
})
