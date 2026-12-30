import { describe, expect, it } from "vitest"
import { CIRCUITO_FORMAT_SPEC } from "../../formatSpec"
import { categoriesBelowMinimum, MIN_CONFIRMED } from "../minimum"
import type { RegistrationStatus } from "../types"

const entries = (categoryId: string, status: RegistrationStatus, count: number) =>
  Array.from({ length: count }, () => ({ categoryId, status }))
const closed = { registration_open: false }

describe("categoriesBelowMinimum", () => {
  it("el mínimo es el cuadro más chico que se puede armar", () => {
    expect(MIN_CONFIRMED).toBe(Math.min(...CIRCUITO_FORMAT_SPEC.drawRules.map((r) => r.minN)))
  })

  it("cuenta solo las confirmadas, por categoría", () => {
    const categories = [{ id: "a" }, { id: "b" }, { id: "c" }]
    const all = [
      ...entries("a", "confirmed", 4),
      ...entries("b", "confirmed", 3),
      ...entries("b", "pending", 5),
      ...entries("b", "rejected", 5),
    ]
    expect(categoriesBelowMinimum(closed, categories, all)).toEqual([
      { category: { id: "b" }, confirmed: 3 },
      { category: { id: "c" }, confirmed: 0 },
    ])
  })

  it("con la inscripción abierta no avisa; sin la marca (migración 028 sin correr) vale como cerrada", () => {
    expect(categoriesBelowMinimum({ registration_open: true }, [{ id: "a" }], [])).toEqual([])
    expect(categoriesBelowMinimum({}, [{ id: "a" }], [])).toHaveLength(1)
  })
})
