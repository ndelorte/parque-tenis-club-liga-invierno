import { describe, expect, it } from "vitest"
import type { CircuitoMatchRow } from "@/lib/data/circuito/types"
import { FINISHED } from "@/lib/fixtures/circuitoDraw"
import {
  categoryProgress,
  categoryRound,
  isCompactCategoryList,
  mostAdvancedCategories,
  type CategoryRound,
} from "../categoryRound"
import { drawCategory } from "./drawCategory"

const round = (size: number, r: number, played: number, options: Parameters<typeof drawCategory>[3] = {}) => {
  const { matches } = drawCategory(size, r, played, options)
  return categoryRound({ year: 2027, drawSize: size, matches })
}

describe("categoryRound: cuadros de eliminación", () => {
  it("sin cruces: Sin sortear", () => {
    expect(categoryRound({ year: 2027, drawSize: null, matches: [] }).label).toBe("Sin sortear")
    expect(categoryRound({ year: 2027, drawSize: 8, matches: [] }).kind).toBe("not_drawn")
  })

  it.each([
    [32, 1, 0, "16avos de final"],
    [32, 1, 15, "16avos de final"],
    [32, 2, 0, "Octavos de final"],
    [27, 1, 11, "Octavos de final"], // 5 pases libres: no son partidos sin jugar
    [16, 2, 3, "Cuartos de final"],
    [8, 2, 0, "Semifinales"],
    [8, 2, 1, "Semifinales"], // un finalista definido y una semifinal pendiente
    [8, 3, 0, "Final"],
  ])("cuadro de %i, ronda %i con %i jugados: %s", (size, r, played, label) => {
    expect(round(size, r, played).label).toBe(label)
  })

  it("un partido atrasado de una ronda anterior manda", () => {
    const { matches } = drawCategory(8, 3, 0)
    const late = matches.map((m) => (m.bracket === "main" && m.round_number === 1 && m.position === 0 ? { ...m, winner_id: null, score: null } : m))
    expect(categoryRound({ year: 2027, drawSize: 8, matches: late }).label).toBe("Cuartos de final")
  })

  it("final jugada: Finalizado, aunque falte jugar el repechaje", () => {
    const { matches } = drawCategory(8, 3, 1)
    expect(matches.some((m) => m.bracket === "repechaje" && !m.winner_id)).toBe(true)
    expect(categoryRound({ year: 2027, drawSize: 8, matches })).toEqual({ kind: "finished", label: "Finalizado" })
  })

  it("importado con rondas sin cargar: la última cargada no es la final", () => {
    const { matches } = drawCategory(8, 2, 0)
    const onlyPlayed = matches.filter((m) => m.bracket === "main" && m.winner_id)
    expect(categoryRound({ year: 2026, drawSize: 8, matches: onlyPlayed }).label).toBe("Semifinales")
  })
})

describe("categoryRound: formatos de zona", () => {
  it("4 inscriptos: Zonas, Final con los dos finalistas y Finalizado", () => {
    expect(round(4, 1, 5).label).toBe("Zonas")
    expect(round(4, 2, 0).label).toBe("Final")
    expect(round(4, 2, 1).label).toBe("Finalizado")
  })

  it("5 inscriptos: Zonas hasta el último partido y Finalizado", () => {
    expect(round(5, 1, 9).label).toBe("Zonas")
    expect(round(5, 1, 10).label).toBe("Finalizado")
  })

  it.each([6, 7])("%i inscriptos: Zonas, Semifinales, Final y Finalizado", (size) => {
    expect(round(size, 1, 2).label).toBe("Zonas")
    expect(round(size, 2, 0).label).toBe("Semifinales")
    expect(round(size, 2, 1).label).toBe("Semifinales")
    expect(round(size, 3, 0).label).toBe("Final")
    expect(round(size, 3, 1).label).toBe("Finalizado")
  })

  it("empate a definir en el primer puesto: no pasa nadie y sigue en Zonas", () => {
    const { matches } = drawCategory(4, 1, 6, { zoneTie: true })
    const tied = categoryProgress({ year: 2027, drawSize: 4, matches })
    expect(tied.round.label).toBe("Zonas")
    expect(tied.waitingForZone).toBe(true)
    // En 2026 el partido entre ellos y la preclasificación sí definían.
    expect(categoryRound({ year: 2026, drawSize: 4, matches }).label).toBe("Final")
    // Si la final se jugó, el empate se resolvió.
    const played = matches.map((m) => (m.round_number === 2 ? { ...m, winner_id: m.participant_a_id, score: "6-4 6-4" } : m))
    expect(categoryRound({ year: 2027, drawSize: 4, matches: played }).label).toBe("Finalizado")
  })

  it("importados de Challonge: la numeración de rondas no cambia la respuesta", () => {
    for (const size of [4, 5, 6]) {
      const { matches } = drawCategory(size, FINISHED.round, 0)
      // Cada partido en su propia "fecha", sin zona y sin rondas del panel.
      const imported: CircuitoMatchRow[] = matches.map((m, i) => ({ ...m, round_number: i + 1, position: 0, zone: null }))
      expect(categoryRound({ year: 2026, drawSize: size, matches: imported }).label, String(size)).toBe("Finalizado")
      expect(categoryRound({ year: 2026, drawSize: size, matches: imported.slice(0, 2) }).label, String(size)).toBe("Zonas")
    }
  })
})

describe("mostAdvancedCategories", () => {
  const at = (id: string, r: CategoryRound) => ({ id, round: r })
  const notDrawn = categoryRound({ year: 2027, drawSize: null, matches: [] })
  const advanced = (list: { id: string; round: CategoryRound }[]) => mostAdvancedCategories(list).map((c) => c.id)

  it("resalta todas las que están en la ronda más avanzada, sin tocar el orden", () => {
    expect(
      advanced([at("cuartos", round(8, 1, 0)), at("semis", round(8, 2, 0)), at("zonas", round(6, 1, 1)), at("semis-de-zonas", round(6, 2, 0))]),
    ).toEqual(["semis", "semis-de-zonas"])
  })

  it("16avos es una ronda válida, y más que un cuadro de 64", () => {
    expect(advanced([at("zonas", round(4, 1, 0)), at("16avos", round(32, 1, 0)), at("64", round(40, 1, 0))])).toEqual(["16avos"])
  })

  it("no compiten Sin sortear, Finalizado ni las zonas solas", () => {
    expect(advanced([at("fin", round(8, 3, 1)), at("sin", notDrawn), at("octavos", round(16, 1, 0))])).toEqual(["octavos"])
    expect(advanced([at("fin", round(8, 3, 1)), at("sin", notDrawn), at("zonas", round(4, 1, 0))])).toEqual([])
    expect(advanced([])).toEqual([])
  })
})

describe("isCompactCategoryList", () => {
  it("desde 7 categorías", () => {
    expect([1, 6, 7, 18].map(isCompactCategoryList)).toEqual([false, false, true, true])
  })
})
