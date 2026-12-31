import { describe, expect, it } from "vitest"
import { isDateOnly } from "@/lib/dates/dateOnly"
import { AMERICANOS_CALENDAR_2027, CIRCUITO_CALENDAR_2027 } from "../calendar2027"
import { pointsForInstance, type CircuitoInstance } from "../pointsTable"

describe("calendario 2027", () => {
  it("un torneo por mes, más el Mid Master en julio y el Final Master en diciembre", () => {
    expect(CIRCUITO_CALENDAR_2027.map((t) => `${t.month} ${t.name}${t.isGrandSlam ? " (GS)" : ""}`)).toEqual([
      "1 Australia Open (GS)",
      "2 Argentina Open",
      "3 Miami Open",
      "4 Monte Carlo",
      "5 Roland Garros (GS)",
      "6 Halle Open",
      "7 Mid Master",
      "7 Wimbledon (GS)",
      "8 Cincinnati Open",
      "9 US Open (GS)",
      "10 China Open",
      "11 Paris Open",
      "12 Belgrado Open",
      "12 Final Master",
    ])
    expect(CIRCUITO_CALENDAR_2027.filter((t) => t.kind === "monthly").map((t) => t.month)).toEqual(
      Array.from({ length: 12 }, (_, i) => i + 1),
    )
  })

  it("los 10 americanos, en orden de fecha", () => {
    expect(AMERICANOS_CALENDAR_2027.map((a) => `${a.date} ${a.kind}`)).toEqual([
      "2027-03-24 doble",
      "2027-03-26 single",
      "2027-04-02 mixto",
      "2027-05-25 doble",
      "2027-06-20 single",
      "2027-07-09 mixto",
      "2027-08-16 doble",
      "2027-10-03 aniversario",
      "2027-10-11 single",
      "2027-11-20 mixto",
    ])
    expect(AMERICANOS_CALENDAR_2027.every((a) => isDateOnly(a.date))).toBe(true)
  })

  it("Grand Slam = puntos dobles", () => {
    const instances: CircuitoInstance[] = [
      "champion", "runner_up", "semifinalist", "quarterfinalist", "round_of_16", "round_of_32_plus",
    ]
    for (const i of instances) expect(pointsForInstance(i, true)).toBe(2 * pointsForInstance(i, false))
  })
})
