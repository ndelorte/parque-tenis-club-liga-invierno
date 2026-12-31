import { describe, expect, it } from "vitest"
import { AMERICANO_STEPS, americanoCategories, americanoResultsProblem, awardsPoints, pointsForStep } from "../americanos"
import { CIRCUITO_CATEGORIES_2027 } from "../fixedCategories"

describe("escalones y puntos (A3 y A4)", () => {
  it("250 / 160 / 100 / 50 / 25 / 10", () => {
    expect(AMERICANO_STEPS.map((s) => `${s.name} ${pointsForStep(s.id)}`)).toEqual([
      "Campeón 250", "Subcampeón 160", "Semifinal 100", "Cuartos 50", "Octavos 25", "Participó 10",
    ])
  })

  it("el Aniversario no suma", () => {
    expect((["single", "doble", "mixto", "aniversario"] as const).map(awardsPoints)).toEqual([true, true, true, false])
  })
})

describe("categorías de cada modalidad", () => {
  it("single, doble y mixto se reparten las 18, con el slug del Ranking; el Aniversario no tiene", () => {
    const slugs = (kind: Parameters<typeof americanoCategories>[0]) => americanoCategories(kind, 2027).map((c) => c.slug)
    expect([...slugs("single"), ...slugs("doble"), ...slugs("mixto")]).toEqual(CIRCUITO_CATEGORIES_2027.map((c) => c.slug))
    expect(slugs("single")).toHaveLength(9)
    expect(slugs("doble")[0]).toBe("caballeros-primera-dobles")
    expect(slugs("mixto")).toEqual(["mixto-primera-dobles", "mixto-intermedia-dobles", "mixto-segunda-dobles"])
    expect(slugs("aniversario")).toEqual([])
  })
})

describe("validación de los resultados", () => {
  const champion = (...playerIds: string[]) => ({ step: "champion" as const, playerIds })
  const semi = (...playerIds: string[]) => ({ step: "semifinal" as const, playerIds })

  it("varios pueden compartir cualquier escalón, y se puede guardar sin ninguno", () => {
    expect(americanoResultsProblem("single", [champion("a"), champion("b"), semi("c"), semi("d"), semi("e")])).toBeNull()
    expect(americanoResultsProblem("doble", [champion("a", "b"), semi("c", "d"), semi("e", "f")])).toBeNull()
    expect(americanoResultsProblem("mixto", [])).toBeNull()
  })

  it("nadie figura dos veces en la categoría, tampoco en dos parejas ni con sí mismo", () => {
    for (const problem of [
      americanoResultsProblem("single", [champion("a"), semi("a")]),
      americanoResultsProblem("doble", [champion("a", "b"), semi("c", "a")]),
      americanoResultsProblem("mixto", [champion("a", "a")]),
    ])
      expect(problem).toMatch(/dos veces/)
  })

  it("en single es de un jugador; en doble y mixto, de una pareja", () => {
    expect(americanoResultsProblem("single", [champion("a", "b")])).toMatch(/un jugador/)
    expect(americanoResultsProblem("doble", [champion("a")])).toMatch(/pareja/)
    expect(americanoResultsProblem("mixto", [champion("a")])).toMatch(/pareja/)
  })

  it("el Aniversario no acepta resultados hasta que se defina cómo se cargan", () => {
    expect(americanoResultsProblem("aniversario", [champion("a")])).toMatch(/Aniversario/)
  })
})
