import { describe, expect, it } from "vitest"
import { hasSchedule, lostScheduleMessage, readSchedule, scheduleColumns, scheduledLabels, TIME_WITHOUT_DAY } from "../matchSchedule"
import { matchScheduleSchema, matchSchedulesSchema } from "../matchScheduleSchema"
import { countByVenue, DEFAULT_VENUE, venueList, venueOf } from "../venues"

const ID = "00000000-0000-4000-8000-000000000001"
const input = (over = {}) => ({ matchId: ID, date: "2027-02-05", time: "18:00", venueId: "ducilo", ...over })
const DUCILO = { id: "ducilo", name: "Ducilo", address: "Calle 151 esquina 5, Berazategui", mapUrl: "https://share.google/x" }
const EMPTY = { date: null, time: null, venueId: null }

describe("leer día, hora y sede", () => {
  it("corta los segundos y no corre la fecha", () => {
    expect(readSchedule({ scheduled_date: "2027-02-05", scheduled_time: "23:30:00", venue_id: "ducilo" })).toEqual({
      date: "2027-02-05",
      time: "23:30",
      venueId: "ducilo",
    })
  })
  it("sin la migración 034 no hay sede cargada", () => {
    expect(readSchedule({ scheduled_date: null, scheduled_time: null })).toEqual(EMPTY)
    expect(hasSchedule(EMPTY)).toBe(false)
  })
})

describe("lo que manda el panel", () => {
  const messageOf = (over: object) => matchScheduleSchema.safeParse(input(over)).error?.issues[0].message

  it("acepta un partido completo, sin hora, solo con sede o vacío", () => {
    for (const over of [{}, { time: null }, { date: null, time: null }, { date: null, time: null, venueId: "parque-tenis" }])
      expect(matchScheduleSchema.safeParse(input(over)).success).toBe(true)
  })
  it("rechaza un día o una hora que no existen", () => {
    expect(messageOf({ date: "2027-02-30" })).toMatch(/día/)
    expect(messageOf({ date: "05/02/2027" })).toMatch(/día/)
    expect(messageOf({ date: "" })).toMatch(/día/)
    for (const year of ["0027", "0202", "1927", "2207"]) expect(messageOf({ date: `${year}-02-05` })).toMatch(/año/)
    expect(messageOf({ time: "24:00" })).toMatch(/hora/)
    expect(messageOf({ time: "9:00" })).toMatch(/hora/)
  })
  it("rechaza una hora sin día, un partido sin id y una lista vacía", () => {
    expect(messageOf({ date: null })).toBe(TIME_WITHOUT_DAY)
    expect(messageOf({ matchId: "x" })).toBeTruthy()
    expect(matchSchedulesSchema.safeParse([]).success).toBe(false)
  })
  it("guarda vacía la sede por defecto", () => {
    expect(scheduleColumns(input())).toEqual({ scheduled_date: "2027-02-05", scheduled_time: "18:00", venue_id: "ducilo" })
    expect(scheduleColumns(input({ venueId: DEFAULT_VENUE.id })).venue_id).toBeNull()
  })
})

describe("aviso antes de borrar partidos programados", () => {
  it("nombra solo los que tienen algo cargado", () => {
    expect(
      scheduledLabels([
        EMPTY,
        { ...EMPTY, date: "2027-02-05", time: "18:00" },
        { ...EMPTY, date: "2027-02-06" },
        { ...EMPTY, venueId: "ducilo" },
      ]),
    ).toEqual(["Viernes 5 de febrero, 18:00 h", "Sábado 6 de febrero", "Sin día, con la sede elegida"])
  })
  it("dice cuántos son y corta la lista", () => {
    expect(lostScheduleMessage(["uno"])).toContain("1 partido ya programado:")
    const text = lostScheduleMessage(Array.from({ length: 10 }, (_, i) => `p${i}`))
    expect(text).toContain("10 partidos ya programados")
    expect(text).toContain("- p7\n- y 2 más")
  })
})

describe("sedes", () => {
  it("la de siempre va primera y con los datos del club", () => {
    expect(venueList([DUCILO, { ...DEFAULT_VENUE, address: "vieja" }])).toEqual([DEFAULT_VENUE, DUCILO])
  })
  it("un partido sin sede es en Parque Tenis; una que no está en la lista es un error", () => {
    const venues = venueList([DUCILO])
    expect(venueOf(venues, null)).toBe(DEFAULT_VENUE)
    expect(venueOf(venues, undefined)).toBe(DEFAULT_VENUE)
    expect(venueOf(venues, "ducilo")).toBe(DUCILO)
    expect(() => venueOf(venues, "otra")).toThrow()
  })
  it("cuenta los partidos de cada una, también las que no tienen", () => {
    const venues = venueList([DUCILO])
    const count = (ids: (string | null | undefined)[]) => countByVenue(venues, ids).map((c) => c.matches)
    expect(count([null, "ducilo", undefined, "parque-tenis"])).toEqual([3, 1])
    expect(count([])).toEqual([0, 0])
  })
})
