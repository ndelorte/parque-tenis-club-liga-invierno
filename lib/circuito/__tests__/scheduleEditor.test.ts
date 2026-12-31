import { TIME_WITHOUT_DAY } from "../matchSchedule"
import { describe, expect, it } from "vitest"
import { EMPTY_FIELDS, fieldsError, isFreePass, lostEdits, pendingLabel, sameFields, scheduleGroups, shownSchedule, toFields, toInput, type MatchSlotRow } from "../scheduleEditor"

const row = (over: Partial<MatchSlotRow>): MatchSlotRow => ({
  id: "m",
  bracket: "main",
  round_number: 1,
  position: 0,
  zone: null,
  participant_a_id: "a",
  participant_b_id: "b",
  winner_id: null,
  score: null,
  ...over,
})
const names = { a: "Ana", b: "Bea", c: "Caro" }

describe("campos del panel", () => {
  it("van y vuelven sin cambiar lo guardado", () => {
    const fields = toFields({ date: "2027-02-05", time: "18:00", venueId: null })
    expect(fields).toEqual({ date: "2027-02-05", time: "18:00", venueId: "parque-tenis" })
    expect(toInput("m", fields)).toEqual({ matchId: "m", date: "2027-02-05", time: "18:00", venueId: "parque-tenis" })
    expect(toInput("m", { ...fields, date: "", time: "" })).toMatchObject({ date: null, time: null })
  })
  it("sabe qué cambió y qué falta", () => {
    const saved = toFields({ date: null, time: null, venueId: null })
    expect(sameFields(saved, { ...saved })).toBe(true)
    expect(sameFields(saved, { ...saved, venueId: "ducilo" })).toBe(false)
    expect(fieldsError(saved)).toBeNull()
    expect(fieldsError({ ...saved, time: "18:00" })).toBe(TIME_WITHOUT_DAY)
    expect([0, 1, 2].map(pendingLabel)).toEqual([
      "Sin cambios pendientes",
      "1 partido con cambios sin guardar",
      "2 partidos con cambios sin guardar",
    ])
  })
})

describe("escrito a medias", () => {
  const saved = toFields({ date: null, time: null, venueId: null })
  it("cuenta como cambio pendiente y no se puede guardar", () => {
    const day = { ...saved, incomplete: { date: true } }
    expect(sameFields(day, saved)).toBe(false)
    expect(fieldsError({ ...day, time: "18:00" })).toContain("Completá el día")
    expect(fieldsError({ ...saved, date: "2027-02-05", incomplete: { time: true } })).toContain("Completá la hora")
  })
  it("al completarlo o borrarlo deja de contar", () => {
    const fixed = { ...saved, incomplete: { date: false, time: false } }
    expect(sameFields(fixed, saved)).toBe(true)
    expect(fieldsError(fixed)).toBeNull()
  })
})

describe("pases libres", () => {
  it("en la 1.ª ronda, un inscripto sin rival; más adelante, falta definir", () => {
    const bye = row({ participant_b_id: null })
    const semifinal = row({ id: "s", round_number: 2, participant_b_id: null })
    expect(isFreePass(bye, [bye, semifinal])).toBe(true)
    expect(isFreePass(semifinal, [bye, semifinal])).toBe(false)
    expect(isFreePass(row({}), [])).toBe(false)
  })
  it("en el repechaje, solo si ya pasó de ronda sin jugar", () => {
    const first = row({ bracket: "repechaje", participant_b_id: null })
    const next = row({ id: "n", bracket: "repechaje", round_number: 2, participant_a_id: "a", participant_b_id: null })
    expect(isFreePass(first, [first, { ...next, participant_a_id: null }])).toBe(false)
    expect(isFreePass(first, [first, next])).toBe(true)
  })
})

describe("un pase libre que ya estaba programado", () => {
  const bye = row({ participant_b_id: null, scheduled_date: "2027-02-05" })
  it("queda en el editor, marcado, para poder vaciarlo", () => {
    expect(scheduleGroups([bye], "single_elimination", names)[0].matches).toMatchObject([{ freePass: true, saved: { date: "2027-02-05" } }])
    expect(scheduleGroups([{ ...bye, scheduled_date: null, venue_id: "ducilo" }], "single_elimination", names)).toHaveLength(1)
    expect(scheduleGroups([{ ...bye, scheduled_date: null }], "single_elimination", names)).toEqual([])
  })
  it("no se muestra como programado", () => {
    expect(shownSchedule(bye, [bye])).toBeNull()
    const match = row({ scheduled_date: "2027-02-05", scheduled_time: "18:00:00" })
    expect(shownSchedule(match, [match])).toEqual({ date: "2027-02-05", time: "18:00", venueId: null })
  })
})

describe("partidos para programar", () => {
  it("por ronda, también sin rivales, y sin los pases libres", () => {
    const groups = scheduleGroups(
      [
        row({ id: "rep", bracket: "repechaje", participant_a_id: null, participant_b_id: null }),
        row({ id: "final", round_number: 2, participant_a_id: null, participant_b_id: "c", venue_id: "ducilo" }),
        row({ id: "bye", position: 1, participant_a_id: "c", participant_b_id: null }),
        row({ id: "semi", winner_id: "a", score: "6-0 6-0", scheduled_date: "2027-02-05", scheduled_time: "18:00:00" }),
      ],
      "single_elimination",
      names,
    )
    expect(groups.map((g) => [g.label, g.matches.map((m) => m.id)])).toEqual([
      ["Semifinal", ["semi"]],
      ["Final", ["final"]],
      ["Repechaje — Final", ["rep"]],
    ])
    expect(groups[0].matches[0]).toEqual({
      id: "semi",
      title: "Ana vs Bea",
      played: true,
      freePass: false,
      saved: { date: "2027-02-05", time: "18:00", venueId: "parque-tenis" },
    })
    expect(groups[1].matches[0]).toMatchObject({ title: "Por definir vs Caro", saved: { venueId: "ducilo" } })
  })
  it("separa las zonas", () => {
    const groups = scheduleGroups([row({ zone: "B" }), row({ id: "x", zone: "A" })], "groups_then_knockout", names)
    expect(groups.map((g) => g.label)).toEqual(["Zona A", "Zona B"])
  })
})

it("avisa solo por los cambios que se perdieron, no por un pase libre que se vació", () => {
  const edited = { ...EMPTY_FIELDS, date: "2027-02-05", freePass: false }
  expect(lostEdits({ a: edited, b: edited }, ["a", "b"])).toBe(0)
  expect(lostEdits({ a: edited, b: edited }, ["a"])).toBe(1)
  expect(lostEdits({ a: { ...EMPTY_FIELDS, freePass: true } }, [])).toBe(0)
  expect(lostEdits({ a: { ...edited, freePass: true } }, [])).toBe(1)
  expect(lostEdits({ a: { ...EMPTY_FIELDS, freePass: false } }, [])).toBe(1)
})
