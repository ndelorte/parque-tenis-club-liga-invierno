import { describe, expect, it } from "vitest"
import { branchOf, groupByBranch, initials, splitRoster } from "../teamListing"

describe("branchOf", () => {
  it("saca la letra final de la categoría", () => {
    expect(branchOf("Damas A")).toBe("Damas")
    expect(branchOf("Caballeros B")).toBe("Caballeros")
    expect(branchOf("Mixto  A ")).toBe("Mixto")
  })
  it("una categoría sin letra final es su propia rama", () => {
    expect(branchOf("Veteranos")).toBe("Veteranos")
    expect(branchOf("Damas +50")).toBe("Damas +50")
  })
})

describe("groupByBranch", () => {
  it("junta A y B de cada rama respetando el orden de llegada", () => {
    const groups = ["Damas A", "Damas B", "Caballeros A", "Mixto A", "Caballeros B"].map((categoryName) => ({ categoryName }))
    expect(groupByBranch(groups).map((b) => [b.branch, b.groups.map((g) => g.categoryName)])).toEqual([
      ["Damas", ["Damas A", "Damas B"]],
      ["Caballeros", ["Caballeros A", "Caballeros B"]],
      ["Mixto", ["Mixto A"]],
    ])
  })
})

describe("initials", () => {
  it("primera y última palabra", () => {
    expect(initials("Zapacosta Gabriela")).toBe("ZG")
    expect(initials("Rojas Perassi Lucía")).toBe("RL")
    expect(initials("  álvarez  maría paula ")).toBe("ÁP")
  })
  it("una palabra o vacío", () => {
    expect(initials("Pelé")).toBe("P")
    expect(initials("  ")).toBe("")
  })
})

describe("splitRoster", () => {
  it("separa al capitán y ordena al resto", () => {
    expect(splitRoster(["Tejeda Sabrina", "Zapacosta Gabriela", "Alcocel Miriam"], "Zapacosta Gabriela")).toEqual({
      captain: "Zapacosta Gabriela",
      players: ["Alcocel Miriam", "Tejeda Sabrina"],
    })
  })
  it("sin capitán en la lista, todos quedan como jugadores", () => {
    expect(splitRoster(["B", "A"], "—")).toEqual({ captain: null, players: ["A", "B"] })
  })
  it("un capitán sin nombre (\"—\") no se destaca aunque haya un jugador sin nombre", () => {
    expect(splitRoster(["—", "Ana"], "—")).toEqual({ captain: null, players: ["—", "Ana"] })
  })
  it("un homónimo del capitán no se pierde", () => {
    expect(splitRoster(["Ana", "Ana"], "Ana")).toEqual({ captain: "Ana", players: ["Ana"] })
  })
})
