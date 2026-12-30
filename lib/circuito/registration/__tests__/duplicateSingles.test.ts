import { describe, expect, it } from "vitest"
import { findDuplicateSingles } from "../duplicateSingles"

const entry = (id: string, playerName: string, over: object = {}) => ({
  id,
  playerName,
  categoryId: "segunda",
  partnerName: null as string | null,
  status: "pending" as const,
  ...over,
})
const found = (...entries: Parameters<typeof findDuplicateSingles>[0]) => Object.fromEntries(findDuplicateSingles(entries))

describe("persona repetida en single", () => {
  it("marca las dos, con el nombre igual, al revés, sin tilde o con un error de tipeo", () => {
    for (const name of ["Salas Martín", "martin salas", "Salas Martim"]) {
      expect(found(entry("a", "Salas Martín"), entry("b", name))).toEqual({ a: ["b"], b: ["a"] })
    }
  })

  it("también contra una ya confirmada, pero no contra una rechazada", () => {
    expect(found(entry("a", "Salas Martín"), entry("b", "Salas Martín", { status: "confirmed" }))).toEqual({ a: ["b"], b: ["a"] })
    expect(found(entry("a", "Salas Martín"), entry("b", "Salas Martín", { status: "rejected" }))).toEqual({})
  })

  it("no marca otra categoría, dobles ni personas distintas", () => {
    expect(
      found(
        entry("a", "Salas Martín"),
        entry("b", "Salas Martín", { categoryId: "tercera" }),
        entry("c", "Salas Martín", { partnerName: "Rivas Juan" }),
        entry("d", "Quiroga Tomás"),
      ),
    ).toEqual({})
  })
})
