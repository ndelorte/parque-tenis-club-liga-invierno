import { describe, it, expect } from "vitest"
import { confirmLeaveMessage, countPending, isDraftDirty, pendingLabel, summarizeSave } from "../pendingChanges"

const d = (date: string, time: string, savedDate = "2026-07-01", savedTime = "20:00") => ({ date, time, savedDate, savedTime })

describe("cambios pendientes", () => {
  it("detecta día u hora distintos de lo guardado", () => {
    expect(isDraftDirty(d("2026-07-01", "20:00"))).toBe(false)
    expect(isDraftDirty(d("2026-07-02", "20:00"))).toBe(true)
    expect(isDraftDirty(d("2026-07-01", "21:00"))).toBe(true)
  })
  it("cuenta y rotula", () => {
    expect(countPending([d("2026-07-01", "20:00"), d("2026-07-02", "20:00"), d("", "")])).toBe(2)
    expect(pendingLabel(0)).toBe("Sin cambios pendientes")
    expect(pendingLabel(1)).toBe("1 serie con cambios sin guardar")
    expect(pendingLabel(3)).toBe("3 series con cambios sin guardar")
  })
  it("arma el mensaje de confirmación con la cantidad", () => {
    expect(confirmLeaveMessage(1, "Mixto A")).toContain("1 serie con día u hora sin guardar en Mixto A")
    expect(confirmLeaveMessage(4, "Mixto A")).toContain("4 series")
  })
})

describe("summarizeSave", () => {
  const ok = (id: string) => ({ seriesId: id, label: id, success: true })
  const ko = (id: string, error?: string) => ({ seriesId: id, label: `Eq ${id}`, success: false, error })
  it("todo guardado", () => {
    const s = summarizeSave([ok("a"), ok("b")])
    expect(s).toMatchObject({ allSaved: true, message: null, savedIds: ["a", "b"], failedIds: [] })
  })
  it("sesión vencida", () => {
    const s = summarizeSave([ko("a", "No autorizado"), ko("b", "No autorizado")])
    expect(s.unauthorized).toBe(true)
    expect(s.message).toBe("No autorizado")
  })
  it("guardado parcial dice cuántas y cuáles", () => {
    const s = summarizeSave([ok("a"), ko("b", "Error X"), ok("c")])
    expect(s.allSaved).toBe(false)
    expect(s.savedIds).toEqual(["a", "c"])
    expect(s.failedIds).toEqual(["b"])
    expect(s.message).toContain("Se guardaron 2 series y fallaron 1: Eq b.")
    expect(s.message).toContain("Error X")
  })
  it("ninguna guardada", () => {
    const s = summarizeSave([ko("a"), ko("b")])
    expect(s.message).toContain("No se pudo guardar ninguna de las 2 series: Eq a; Eq b.")
  })
  it("una sola guardada usa singular", () => {
    expect(summarizeSave([ok("a"), ko("b")]).message).toContain("Se guardó 1 serie y fallaron 1")
  })
})
