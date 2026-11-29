import { describe, it, expect } from "vitest"
import { normalizeTime, resolveScheduleChange, type ScheduleCurrent } from "../resolveScheduleChange"

const empty: ScheduleCurrent = {
  scheduled_date: null,
  scheduled_time: null,
  original_scheduled_date: null,
  original_scheduled_time: null,
  status: "scheduled",
}

describe("normalizeTime", () => {
  it("recorta los segundos y respeta vacío", () => {
    expect(normalizeTime("20:00:00")).toBe("20:00")
    expect(normalizeTime("20:00")).toBe("20:00")
    expect(normalizeTime("")).toBeNull()
    expect(normalizeTime(null)).toBeNull()
  })
})

describe("resolveScheduleChange", () => {
  it("serie sin día ni hora: cargar solo el día no inventa hora ni reprograma", () => {
    expect(resolveScheduleChange(empty, { date: "2026-12-05", time: "" })).toEqual({
      scheduled_date: "2026-12-05",
      scheduled_time: null,
      original_scheduled_date: "2026-12-05",
      original_scheduled_time: null,
      status: "scheduled",
    })
  })

  it("serie sin día ni hora: cargar día y hora es la carga inicial", () => {
    const r = resolveScheduleChange(empty, { date: "2026-12-05", time: "20:30" })
    expect(r.status).toBe("scheduled")
    expect(r.original_scheduled_date).toBe("2026-12-05")
    expect(r.original_scheduled_time).toBe("20:30")
  })

  it("agregar la hora a una serie que ya tenía día no la reprograma", () => {
    const current = { ...empty, scheduled_date: "2026-12-05", original_scheduled_date: "2026-12-05" }
    const r = resolveScheduleChange(current, { date: "2026-12-05", time: "20:00" })
    expect(r.status).toBe("scheduled")
    expect(r.scheduled_time).toBe("20:00")
    expect(r.original_scheduled_time).toBe("20:00")
  })

  it("cambiar un día ya cargado reprograma y conserva el original", () => {
    const current = {
      ...empty,
      scheduled_date: "2026-12-05",
      scheduled_time: "20:00:00",
      original_scheduled_date: "2026-12-05",
      original_scheduled_time: "20:00:00",
    }
    const r = resolveScheduleChange(current, { date: "2026-12-12", time: "20:00" })
    expect(r).toEqual({
      scheduled_date: "2026-12-12",
      scheduled_time: "20:00",
      original_scheduled_date: "2026-12-05",
      original_scheduled_time: "20:00",
      status: "rescheduled",
    })
  })

  it("volver al día original deja la serie como programada", () => {
    const current = {
      ...empty,
      scheduled_date: "2026-12-12",
      original_scheduled_date: "2026-12-05",
      original_scheduled_time: "20:00:00",
      scheduled_time: "20:00:00",
      status: "rescheduled",
    }
    expect(resolveScheduleChange(current, { date: "2026-12-05", time: "20:00" }).status).toBe("scheduled")
  })

  it("serie importada (sin originales): el original es lo que tenía", () => {
    const current = { ...empty, scheduled_date: "2026-12-05", scheduled_time: "20:00:00" }
    expect(resolveScheduleChange(current, { date: "2026-12-05", time: "20:00" }).status).toBe("scheduled")
    expect(resolveScheduleChange(current, { date: "2026-12-06", time: "20:00" }).status).toBe("rescheduled")
  })

  it("no pisa el estado de una serie ya jugada", () => {
    const r = resolveScheduleChange({ ...empty, status: "completed" }, { date: "2026-12-05", time: "" })
    expect(r).not.toHaveProperty("status")
  })

  it.each(["in_progress", "cancelled", "walkover"])("una serie %s conserva su estado al editar día u hora", (status) => {
    const r = resolveScheduleChange(
      { ...empty, status, scheduled_date: "2026-12-05", original_scheduled_date: "2026-12-05" },
      { date: "2026-12-12", time: "" },
    )
    expect(r).not.toHaveProperty("status")
    expect(r.scheduled_date).toBe("2026-12-12")
  })

  it("vaciar día y hora guarda null", () => {
    const r = resolveScheduleChange(empty, { date: "", time: "" })
    expect(r.scheduled_date).toBeNull()
    expect(r.scheduled_time).toBeNull()
  })
})
