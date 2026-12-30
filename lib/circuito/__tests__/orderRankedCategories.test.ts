import { describe, it, expect } from "vitest"
import { CIRCUITO_CATEGORIES_2027, orderRankedCategories } from "../fixedCategories"

describe("orderRankedCategories", () => {
  it("las fijas en su orden de siempre y las agregadas a mano al final", () => {
    const found = [
      { name: "Damas Primera", slug: "damas-primera-single", type: "single" as const },
      { name: "Caballeros Cuarta", slug: "caballeros-cuarta-single", type: "single" as const },
      { name: "Caballeros Primera", slug: "caballeros-primera-single", type: "single" as const },
      { name: "Mixto Primera", slug: "mixto-primera-dobles", type: "dobles" as const },
    ]
    expect(orderRankedCategories(found, 2026).map((c) => c.slug)).toEqual([
      "caballeros-primera-single",
      "damas-primera-single",
      "caballeros-cuarta-single",
      "mixto-primera-dobles",
    ])
  })

  it("una categoría nueva con puntos aparece aunque no esté entre las fijas", () => {
    const found = [{ name: "Caballeros Cuarta", slug: "caballeros-cuarta-single", type: "single" as const }]
    expect(orderRankedCategories(found, 2026)).toHaveLength(1)
  })

  it("en 2027 las 18 salen en su orden por nivel, con cualquier cantidad", () => {
    const reversed = [...CIRCUITO_CATEGORIES_2027].reverse()
    expect(orderRankedCategories(reversed, 2027)).toEqual(CIRCUITO_CATEGORIES_2027)
    const some = CIRCUITO_CATEGORIES_2027.filter((_, i) => i % 3 === 0)
    expect(orderRankedCategories([...some].reverse(), 2027)).toEqual(some)
  })
})
