import { describe, expect, it } from "vitest"
import { CIRCUITO_CATEGORIES_2027 } from "@/lib/circuito/fixedCategories"
import { FINAL_MASTER_CATEGORIES } from "../categories"
import { masterCategories, playedCategories } from "../playedCategories"

// Cada categoría en dos torneos del año, con ids distintos.
const loaded = [1, 2].flatMap((month) => CIRCUITO_CATEGORIES_2027.map((c) => ({ ...c, id: `${month}:${c.slug}` }))).reverse()
const inFebruary = (slugs: string[]) => new Set(slugs.map((s) => `2:${s}`))
const ALL = CIRCUITO_CATEGORIES_2027.map((c) => c.slug)

describe("categorías de un Master desde 2027 (S8)", () => {
  it("con las 18 jugadas, van las 18 en el orden por nivel", () => {
    const defs = masterCategories(2027, playedCategories(loaded, inFebruary(ALL), 2027))
    expect(defs.map((d) => d.rankingSlug)).toEqual(ALL)
    expect(defs.map((d) => d.order)).toEqual(ALL.map((_, i) => i + 1))
    expect(defs[0]).toEqual({ name: "Single Caballeros Primera", rankingSlug: "caballeros-primera-single", type: "single", order: 1 })
    expect(defs.at(-1)).toMatchObject({ name: "Doble Mixto Segunda", type: "double" })
    expect(new Set(defs.map((d) => d.name)).size).toBe(18)
  })

  it("con algunas sin jugar, van solo las que tienen un resultado y cada una conserva su lugar", () => {
    const played = ["mixto-primera-dobles", "damas-segunda-single", "caballeros-mas50-primera-single"]
    const defs = masterCategories(2027, playedCategories(loaded, inFebruary(played), 2027))
    expect(defs.map((d) => [d.rankingSlug, d.order])).toEqual([
      ["caballeros-mas50-primera-single", 5],
      ["damas-segunda-single", 9],
      ["mixto-primera-dobles", 16],
    ])
  })

  it("una categoría agregada a mano también entra, después de las fijas", () => {
    const extra = { id: "x", name: "Caballeros +50", slug: "caballeros-mas50-dobles", type: "dobles" as const }
    const defs = masterCategories(2027, playedCategories([...loaded, extra], new Set(["x", "1:mixto-segunda-dobles"]), 2027))
    expect(defs.map((d) => [d.name, d.order])).toEqual([["Doble Mixto Segunda", 18], ["Doble Caballeros +50", 19]])
  })

  it("sin ningún resultado, ninguna", () => {
    expect(masterCategories(2027, playedCategories(loaded, new Set(), 2027))).toEqual([])
  })
})

it("hasta 2026 son las 10 de ese Final Master, sin mirar qué se jugó", () => {
  const defs = masterCategories(2026, [])
  expect(defs.map(({ name, rankingSlug, type }) => ({ name, rankingSlug, type }))).toEqual(FINAL_MASTER_CATEGORIES)
  expect(defs.map((d) => d.order)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
})
