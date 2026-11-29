import { describe, expect, it } from "vitest"
import { deriveEditionStatus, statusForMonth } from "../editionStatus"
import type { CategoryStatusMatch } from "../categoryStatus"

// Categoría de 5 (todos contra todos): 10 partidos, sin final.
function roundRobin5(played: number): { drawSize: number; matches: CategoryStatusMatch[] } {
  const ids = ["a", "b", "c", "d", "e"]
  const pairs = ids.flatMap((x, i) => ids.slice(i + 1).map((y) => [x, y] as const))
  return {
    drawSize: 5,
    matches: pairs.map(([a, b], i) => ({
      bracket: "main" as const,
      round_number: 1,
      zone: null,
      participant_a_id: a,
      participant_b_id: b,
      winner_id: i < played ? a : null,
      score: i < played ? "6-0 6-0" : null,
    })),
  }
}

describe("deriveEditionStatus", () => {
  it("sin resultados en ninguna categoría: próximo", () => {
    expect(deriveEditionStatus([roundRobin5(0), roundRobin5(0)])).toBe("upcoming")
  })

  it("un resultado en cualquier categoría: en juego", () => {
    expect(deriveEditionStatus([roundRobin5(0), roundRobin5(1)])).toBe("active")
  })

  it("sigue en juego mientras falte algún resultado", () => {
    expect(deriveEditionStatus([roundRobin5(10), roundRobin5(9)])).toBe("active")
  })

  it("finalizado cuando todas las categorías con cuadro terminaron", () => {
    expect(deriveEditionStatus([roundRobin5(10), roundRobin5(10)])).toBe("finished")
  })

  it("las categorías sin cuadro no cuentan", () => {
    expect(deriveEditionStatus([roundRobin5(10), { drawSize: null, matches: [] }])).toBe("finished")
  })

  it("sin ningún cuadro no decide (se conserva el estado guardado)", () => {
    expect(deriveEditionStatus([{ drawSize: null, matches: [] }])).toBeNull()
    expect(deriveEditionStatus([])).toBeNull()
  })
})

describe("statusForMonth (hora argentina)", () => {
  it("el 31/12 a las 21 h en Argentina (00:00 UTC del 1/1) todavía es diciembre", () => {
    const now = new Date("2027-01-01T00:00:00Z")
    expect(statusForMonth(2026, 12, now)).toBe("active")
    expect(statusForMonth(2026, 11, now)).toBe("finished")
    expect(statusForMonth(2027, 1, now)).toBe("upcoming")
  })
  it("el 31/12 a las 23 h en Argentina (02:00 UTC) sigue siendo diciembre", () => {
    expect(statusForMonth(2026, 12, new Date("2027-01-01T02:00:00Z"))).toBe("active")
  })
  it("a las 00 h del 1/1 en Argentina (03:00 UTC) ya es enero", () => {
    const now = new Date("2027-01-01T03:00:00Z")
    expect(statusForMonth(2026, 12, now)).toBe("finished")
    expect(statusForMonth(2027, 1, now)).toBe("active")
  })
})
