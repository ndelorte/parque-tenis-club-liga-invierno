import { describe, it, expect } from "vitest"
import {
  findSlotSchedule,
  isValidSlotMatchNumber,
  nextPrefill,
  resolveDisplayedSchedule,
  slotScheduleInputSchema,
  type PlayoffSlotSchedule,
} from "../slotSchedule"
import { isMissingTableError, MIGRATION_022_MESSAGE } from "../migration022"

const CAT = "4b1e2a3c-5d6f-4a7b-8c9d-0e1f2a3b4c5d"
const slot = (phase: PlayoffSlotSchedule["phase"], matchNumber: number, d: string | null = "2026-09-12", t: string | null = "18:00"): PlayoffSlotSchedule => ({
  phase, matchNumber, scheduledDate: d, scheduledTime: t,
})

describe("isValidSlotMatchNumber", () => {
  it("cuartos 1 a 4, semifinal 1 o 2, final y 3.er puesto solo 1", () => {
    expect([1, 2, 3, 4].every((n) => isValidSlotMatchNumber("quarterfinal", n))).toBe(true)
    expect(isValidSlotMatchNumber("quarterfinal", 5)).toBe(false)
    expect(isValidSlotMatchNumber("semifinal", 2)).toBe(true)
    expect(isValidSlotMatchNumber("semifinal", 3)).toBe(false)
    expect(isValidSlotMatchNumber("final", 1)).toBe(true)
    expect(isValidSlotMatchNumber("final", 2)).toBe(false)
    expect(isValidSlotMatchNumber("third_place", 2)).toBe(false)
    expect(isValidSlotMatchNumber("quarterfinal", 0)).toBe(false)
    expect(isValidSlotMatchNumber("quarterfinal", 1.5)).toBe(false)
  })
})

describe("findSlotSchedule", () => {
  const list = [slot("semifinal", 1), slot("semifinal", 2, "2026-09-13"), slot("final", 1)]
  it("busca por fase y número", () => {
    expect(findSlotSchedule(list, "semifinal", 2)?.scheduledDate).toBe("2026-09-13")
    expect(findSlotSchedule(list, "quarterfinal", 1)).toBeUndefined()
    expect(findSlotSchedule(undefined, "final", 1)).toBeUndefined()
  })
})

describe("resolveDisplayedSchedule", () => {
  it("sin serie usa el horario del cruce", () => {
    expect(resolveDisplayedSchedule(undefined, slot("final", 1))).toEqual({ date: "2026-09-12", time: "18:00" })
  })
  it("sin serie ni cruce no hay nada", () => {
    expect(resolveDisplayedSchedule(undefined, undefined)).toEqual({ date: null, time: null })
  })
  it("con serie manda la serie y el cruce se ignora, aunque la serie no tenga fecha", () => {
    expect(resolveDisplayedSchedule({ scheduled_date: "2026-09-20", scheduled_time: "10:00:00" }, slot("final", 1))).toEqual({ date: "2026-09-20", time: "10:00:00" })
    expect(resolveDisplayedSchedule({ scheduled_date: null, scheduled_time: null }, slot("final", 1))).toEqual({ date: null, time: null })
  })
})

describe("slotScheduleInputSchema", () => {
  const base = { categoryId: CAT, phase: "semifinal", matchNumber: 1, scheduledDate: "2026-09-12", scheduledTime: "18:30" }
  it("acepta fecha y hora, solo fecha y todo null", () => {
    expect(slotScheduleInputSchema.safeParse(base).success).toBe(true)
    expect(slotScheduleInputSchema.safeParse({ ...base, scheduledTime: null }).success).toBe(true)
    expect(slotScheduleInputSchema.safeParse({ ...base, scheduledDate: null, scheduledTime: null }).success).toBe(true)
  })
  it("rechaza hora sin fecha", () => {
    expect(slotScheduleInputSchema.safeParse({ ...base, scheduledDate: null }).success).toBe(false)
  })
  it("rechaza fecha u hora mal formadas", () => {
    expect(slotScheduleInputSchema.safeParse({ ...base, scheduledDate: "12/09/2026" }).success).toBe(false)
    expect(slotScheduleInputSchema.safeParse({ ...base, scheduledDate: "2026-02-30" }).success).toBe(false)
    expect(slotScheduleInputSchema.safeParse({ ...base, scheduledTime: "25:00" }).success).toBe(false)
    expect(slotScheduleInputSchema.safeParse({ ...base, scheduledTime: "18:30:00" }).success).toBe(false)
  })
  it("rechaza uuid, fase y número inválidos", () => {
    expect(slotScheduleInputSchema.safeParse({ ...base, categoryId: "x" }).success).toBe(false)
    expect(slotScheduleInputSchema.safeParse({ ...base, phase: "placement" }).success).toBe(false)
    expect(slotScheduleInputSchema.safeParse({ ...base, phase: "final", matchNumber: 2 }).success).toBe(false)
    expect(slotScheduleInputSchema.safeParse({ ...base, matchNumber: 3 }).success).toBe(false)
  })
})

describe("isMissingTableError", () => {
  it("reconoce 42P01 y PGRST205", () => {
    expect(isMissingTableError({ code: "42P01" })).toBe(true)
    expect(isMissingTableError({ code: "PGRST205" })).toBe(true)
    expect(isMissingTableError({ code: "23505" })).toBe(false)
    expect(isMissingTableError(null)).toBe(false)
  })
  it("el mensaje nombra la migración 022", () => {
    expect(MIGRATION_022_MESSAGE).toContain("022")
  })
})

describe("nextPrefill", () => {
  it("campo vacío o con lo precargado: sigue al nuevo horario", () => {
    expect(nextPrefill({ current: "", lastDefault: "", nextDefault: "2026-09-12" })).toBe("2026-09-12")
    expect(nextPrefill({ current: "2026-09-12", lastDefault: "2026-09-12", nextDefault: "2026-09-13" })).toBe("2026-09-13")
  })
  it("horario del cruce borrado: el campo precargado se vacía", () => {
    expect(nextPrefill({ current: "2026-09-12", lastDefault: "2026-09-12", nextDefault: "" })).toBe("")
  })
  it("lo que tipeó el admin se respeta", () => {
    expect(nextPrefill({ current: "2026-10-01", lastDefault: "2026-09-12", nextDefault: "2026-09-13" })).toBe("2026-10-01")
    expect(nextPrefill({ current: "2026-10-01", lastDefault: "2026-09-12", nextDefault: "" })).toBe("2026-10-01")
  })
})

describe("nextPrefill con fecha y hora juntas", () => {
  // Los dos campos se resuelven con los valores previos capturados antes de actualizar.
  const step = (cur: { d: string; t: string }, last: { d: string; t: string }, next: { d: string; t: string }) => ({
    d: nextPrefill({ current: cur.d, lastDefault: last.d, nextDefault: next.d }),
    t: nextPrefill({ current: cur.t, lastDefault: last.t, nextDefault: next.t }),
  })
  it("cambian fecha y hora del cruce a la vez: siguen las dos", () => {
    const A = { d: "2026-09-12", t: "18:00" }
    const B = { d: "2026-09-13", t: "20:30" }
    expect(step(A, A, B)).toEqual(B)
  })
  it("se borra el horario del cruce: se vacían las dos", () => {
    const A = { d: "2026-09-12", t: "18:00" }
    expect(step(A, A, { d: "", t: "" })).toEqual({ d: "", t: "" })
  })
  it("el admin tipeó solo la hora: la fecha sigue al cruce y la hora se respeta", () => {
    const A = { d: "2026-09-12", t: "18:00" }
    expect(step({ d: "2026-09-12", t: "19:15" }, A, { d: "2026-09-13", t: "20:30" })).toEqual({ d: "2026-09-13", t: "19:15" })
  })
})
