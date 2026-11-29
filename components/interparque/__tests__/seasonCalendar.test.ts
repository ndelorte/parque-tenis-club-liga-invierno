import { describe, expect, it } from "vitest"
import { buildSeasonCalendar } from "../seasonCalendar"

describe("buildSeasonCalendar (hora argentina)", () => {
  const edition = { start_date: "2026-09-06", sundays_count: 3 }
  const statuses = (now: Date) => buildSeasonCalendar(edition, now).map((d) => d.status)

  it("el domingo de la fecha, de noche (21 h AR = lunes en UTC), todavía es la próxima y no una jugada", () => {
    expect(statuses(new Date("2026-09-14T00:30:00Z"))).toEqual(["done", "next", "later"])
    // 23:59 del domingo 13/9 en Argentina
    expect(statuses(new Date("2026-09-14T02:59:00Z"))).toEqual(["done", "next", "later"])
  })
  it("pasa a jugada a las 00 h del lunes en Argentina", () => {
    expect(statuses(new Date("2026-09-14T03:00:00Z"))).toEqual(["done", "done", "next"])
  })
  it("antes del primer domingo ninguna está jugada", () => {
    expect(statuses(new Date("2026-09-01T15:00:00Z"))).toEqual(["next", "later", "later"])
  })
})
