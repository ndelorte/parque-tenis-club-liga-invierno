import { describe, expect, it } from "vitest"
import { buildMasterPanels } from "../masterPage"

const mid = (year: number, status: string) => ({ slug: `mid-master-${year}`, year, status })
const final = (year: number, status: string) => ({ slug: `final-master-${year}`, year, status })
const at = (month: number, year = 2027) => ({ year, month })
const order = (...args: Parameters<typeof buildMasterPanels>) => buildMasterPanels(...args).map((p) => [p.id, p.flag])

describe("cuál va primero", () => {
  it("el que está en juego, y lo dice en lugar del mes", () => {
    expect(order(mid(2027, "active"), null, at(9))).toEqual([["mid", "En juego"], ["final", "Diciembre"]])
    expect(order(mid(2026, "finished"), final(2027, "active"), at(5))).toEqual([["final", "En juego"], ["mid", "Julio"]])
    expect(order(mid(2027, "active"), final(2027, "active"), at(12))).toEqual([["mid", "En juego"], ["final", "En juego"]])
  })

  it("si no, el que viene: el Mid Master hasta julio y después el Final Master", () => {
    const first = (...args: Parameters<typeof buildMasterPanels>) => order(...args)[0][0]
    expect(first(mid(2026, "finished"), final(2027, "upcoming"), at(1))).toBe("mid")
    expect(first(mid(2026, "finished"), null, at(7))).toBe("mid")
    expect(first(mid(2027, "finished"), null, at(7))).toBe("final") // el del año ya terminó
    expect(first(mid(2027, "finished"), null, at(8))).toBe("final")
    expect(first(mid(2027, "finished"), final(2027, "finished"), at(12))).toBe("mid") // el próximo ya es el del año que viene
    expect(first(null, null, at(3))).toBe("mid")
  })
})

describe("a dónde lleva cada uno: lo mismo que el menú", () => {
  const links = (...args: Parameters<typeof buildMasterPanels>) =>
    Object.fromEntries(buildMasterPanels(...args).map((p) => [p.id, p.link]))

  it("el Mid Master, a la última edición publicada; el Final Master, a la clasificación o a su edición", () => {
    expect(links(mid(2026, "finished"), final(2027, "upcoming"), at(2))).toEqual({
      mid: { label: "Ver el Mid Master 2026", href: "/circuito-del-parque/especiales/mid-master-2026" },
      final: { label: "Ver quiénes clasifican hoy", href: "/circuito-del-parque/final-master" },
    })
    expect(links(mid(2026, "finished"), final(2027, "finished"), at(12)).final).toEqual({
      label: "Ver el Final Master 2027",
      href: "/circuito-del-parque/especiales/final-master-2027",
    })
  })

  it("si nunca se publicó un Mid Master, no hay página a la cual ir (OQ-71)", () => {
    expect(links(null, null, at(2)).mid).toBeNull()
  })
})
