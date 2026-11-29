import { describe, expect, it } from "vitest"
import { getArgentinaDateKey, getArgentinaMonth, getArgentinaYear } from "../argentina"

// Argentina es UTC-3 todo el año (sin horario de verano).
describe("hora argentina", () => {
  it("el 31/12 a las 20:59 en Argentina (23:59 UTC) sigue siendo el año viejo", () => {
    const now = new Date("2026-12-31T23:59:00Z")
    expect(getArgentinaYear(now)).toBe(2026)
    expect(getArgentinaMonth(now)).toBe(12)
    expect(getArgentinaDateKey(now)).toBe("2026-12-31")
  })
  it("el 31/12 a las 21:00 en Argentina ya es 1/1 en UTC pero acá sigue siendo el año viejo", () => {
    // 21:00 AR = 00:00 UTC del 1/1: un servidor UTC ya diría 2027.
    expect(getArgentinaYear(new Date("2027-01-01T00:00:00Z"))).toBe(2026)
    expect(getArgentinaYear(new Date("2027-01-01T02:59:00Z"))).toBe(2026)
  })
  it("el 1/1 a las 00:00 en Argentina (03:00 UTC) es el año nuevo", () => {
    const now = new Date("2027-01-01T03:00:00Z")
    expect(getArgentinaYear(now)).toBe(2027)
    expect(getArgentinaMonth(now)).toBe(1)
    expect(getArgentinaDateKey(now)).toBe("2027-01-01")
  })
  it("cambio de mes a medianoche argentina", () => {
    expect(getArgentinaMonth(new Date("2026-11-01T02:59:00Z"))).toBe(10)
    expect(getArgentinaMonth(new Date("2026-11-01T03:00:00Z"))).toBe(11)
  })
})
