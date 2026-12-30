import { describe, expect, it } from "vitest"
import { findDuplicatePairs, type PairEntry } from "../duplicatePairs"

const entry = (id: string, playerName: string, partnerName: string | null, over: Partial<PairEntry> = {}): PairEntry => ({
  id,
  categoryId: "dobles",
  status: "pending",
  playerName,
  partnerName,
  ...over,
})
const marked = (...entries: PairEntry[]) => Object.fromEntries(findDuplicatePairs(entries))

describe("findDuplicatePairs", () => {
  it("se anotaron los dos: marca las dos inscripciones", () => {
    expect(marked(entry("a", "Salas Martín", "Rivas Juan"), entry("b", "Rivas Juan", "Salas Martín"))).toEqual({
      a: ["b"],
      b: ["a"],
    })
  })

  it("reconoce otro orden de nombre y apellido, acentos, errores de tipeo y el mismo orden de pareja", () => {
    expect(marked(entry("a", "Salas Martín", "Rivas Juan"), entry("b", "juan rivas", "MARTIN SALAS"))).toHaveProperty("a", ["b"])
    expect(marked(entry("a", "Salas Martín", "Rivas Juan"), entry("b", "Juan Ribas", "Martín Salas"))).toHaveProperty("a", ["b"])
    expect(marked(entry("a", "Salas Martín", "Rivas Juan"), entry("b", "Salas Martín", "Rivas Juan"))).toHaveProperty("a", ["b"])
  })

  it("al compañero lo anotaron solo con el apellido", () => {
    expect(marked(entry("a", "Salas Martín", "Rivas"), entry("b", "Rivas Juan", "Salas Martín"))).toHaveProperty("a", ["b"])
    expect(marked(entry("a", "Salas Martín", "Rivas"), entry("b", "Rivas Juan", "Salas"))).toEqual({})
  })

  it("no marca si solo coincide uno de los dos", () => {
    expect(marked(entry("a", "Salas Martín", "Rivas Juan"), entry("b", "Salas Martín", "Ibarra Pedro"))).toEqual({})
    expect(marked(entry("a", "Salas Martín", "Rivas"), entry("b", "Salas Martín", "Ibarra Pedro"))).toEqual({})
  })

  it("no cruza categorías, ni mira single ni rechazadas; las confirmadas sí", () => {
    const a = entry("a", "Salas Martín", "Rivas Juan")
    const swapped = (over: Partial<PairEntry>) => entry("b", "Rivas Juan", "Salas Martín", over)
    expect(marked(a, swapped({ categoryId: "mixto" }))).toEqual({})
    expect(marked(a, swapped({ status: "rejected" }))).toEqual({})
    expect(marked(a, swapped({ status: "confirmed" }))).toEqual({ a: ["b"], b: ["a"] })
    expect(marked(entry("a", "Salas Martín", null), entry("b", "Salas Martín", null))).toEqual({})
  })

  it("con tres, cada una lleva las otras dos", () => {
    const names = ["Salas Martín", "Rivas Juan"] as const
    expect(marked(entry("a", ...names), entry("b", names[1], names[0]), entry("c", ...names))).toEqual({
      a: ["b", "c"],
      b: ["a", "c"],
      c: ["a", "b"],
    })
  })
})
