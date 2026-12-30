import { describe, it, expect } from "vitest"
import {
  CIRCUITO_CATEGORIES_2027,
  CIRCUITO_FIXED_CATEGORIES,
  categorySlug,
  fixedCategoriesForYear,
} from "../fixedCategories"

describe("categorySlug", () => {
  it("coincide con el slug de las categorías fijas", () => {
    // Los mixtos ("Doble Mixto Intermedia") conservan la forma del slug histórico
    // `mixto-intermedia-dobles` (unificación del 2026-11-05) para no romper URLs
    // ni el agrupado del ranking.
    for (const c of [...CIRCUITO_FIXED_CATEGORIES, ...CIRCUITO_CATEGORIES_2027]) {
      expect(categorySlug(c.name.replace("Doble Mixto", "Mixto"), c.type)).toBe(c.slug)
    }
  })

  it("saca tildes y espacios de más", () => {
    expect(categorySlug("  Caballeros   Cuarta ", "single")).toBe("caballeros-cuarta-single")
    expect(categorySlug("Damás Tercera", "dobles")).toBe("damas-tercera-dobles")
  })

  it("un nombre vacío no genera slug", () => {
    expect(categorySlug("  ", "single")).toBe("")
  })
})

describe("fixedCategoriesForYear", () => {
  it("2026 conserva sus 13", () => {
    expect(fixedCategoriesForYear(2026)).toBe(CIRCUITO_FIXED_CATEGORIES)
    expect(CIRCUITO_FIXED_CATEGORIES).toHaveLength(13)
  })

  it("desde 2027 son 18, en orden fijo por modalidad y nivel", () => {
    expect(fixedCategoriesForYear(2028)).toBe(fixedCategoriesForYear(2027))
    expect(fixedCategoriesForYear(2027).map((c) => `${c.type}: ${c.name}`)).toEqual([
      "single: Caballeros Primera",
      "single: Caballeros Intermedia",
      "single: Caballeros Segunda",
      "single: Caballeros Tercera",
      "single: Caballeros +50 Primera",
      "single: Caballeros +50 Segunda",
      "single: Damas Primera",
      "single: Damas Intermedia",
      "single: Damas Segunda",
      "dobles: Caballeros Primera",
      "dobles: Caballeros Intermedia",
      "dobles: Caballeros Segunda",
      "dobles: Damas Primera",
      "dobles: Damas Intermedia",
      "dobles: Damas Segunda",
      "dobles: Doble Mixto Primera",
      "dobles: Doble Mixto Intermedia",
      "dobles: Doble Mixto Segunda",
    ])
    expect(new Set(CIRCUITO_CATEGORIES_2027.map((c) => c.slug)).size).toBe(18)
  })

  it("salvo +50, que se divide, las de 2026 siguen con el mismo nombre y slug", () => {
    const kept = CIRCUITO_FIXED_CATEGORIES.filter((c) => c.slug !== "caballeros-mas50-single")
    expect(CIRCUITO_CATEGORIES_2027).toEqual(expect.arrayContaining(kept))
  })
})
