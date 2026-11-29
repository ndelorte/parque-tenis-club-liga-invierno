import { describe, expect, it } from "vitest"
import { categoriesWithoutPlayedFinal, finalMasterStatusLabel, isFinalPlayed } from "../finish"

const cat = (name: string, entriesCount: number, finalPlayed: boolean) => ({ category: { name }, entriesCount, finalPlayed })

describe("categoriesWithoutPlayedFinal", () => {
  it("lista las categorías con inscriptos y sin final jugada, en el orden recibido", () => {
    const r = categoriesWithoutPlayedFinal([cat("Libre", 8, true), cat("Cuarta", 6, false), cat("Quinta", 8, false)])
    expect(r).toEqual(["Cuarta", "Quinta"])
  })

  it("sin pendientes devuelve una lista vacía", () => {
    expect(categoriesWithoutPlayedFinal([cat("Libre", 8, true)])).toEqual([])
    expect(categoriesWithoutPlayedFinal([])).toEqual([])
  })

  it("ignora las categorías sin inscriptos (no se juegan)", () => {
    expect(categoriesWithoutPlayedFinal([cat("Dobles Mixto", 0, false), cat("Libre", 7, false)])).toEqual(["Libre"])
  })

  it("una categoría con inscriptos pero sin cuadros cuenta como pendiente", () => {
    expect(categoriesWithoutPlayedFinal([cat("Sexta", 5, false)])).toEqual(["Sexta"])
  })
})

describe("finalMasterStatusLabel", () => {
  it("traduce los tres estados", () => {
    expect(finalMasterStatusLabel("upcoming")).toBe("Borrador")
    expect(finalMasterStatusLabel("active")).toBe("Publicado")
    expect(finalMasterStatusLabel("finished")).toBe("Finalizado")
  })
})

describe("isFinalPlayed", () => {
  it("cuenta con ganador o con estado jugado / W.O.", () => {
    expect(isFinalPlayed({ status: "pending", winner_participant_id: "p1" })).toBe(true)
    expect(isFinalPlayed({ status: "played" })).toBe(true)
    expect(isFinalPlayed({ status: "walkover" })).toBe(true)
  })
  it("un score parcial sin ganador ni estado jugado no cuenta", () => {
    expect(isFinalPlayed({ status: "pending", winner_participant_id: null, score: "6-4" } as never)).toBe(false)
    expect(isFinalPlayed({ status: "scheduled" })).toBe(false)
    expect(isFinalPlayed({})).toBe(false)
  })
})
