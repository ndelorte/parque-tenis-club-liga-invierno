import { describe, expect, it } from "vitest"
import { balancedLines, displayWidthEm, needsLongFlag, titleLayout, titleLines, twoLinesWidthEm, roundLines } from "../displayText"

describe("balancedLines", () => {
  it("corta donde los renglones quedan más parejos", () => {
    expect(balancedLines("Americano de dobles")).toEqual(["Americano", "de dobles"])
    expect(balancedLines("Belgrado Open")).toEqual(["Belgrado", "Open"])
    expect(balancedLines("Americanos")).toEqual(["Americanos"])
  })
})

describe("twoLinesWidthEm", () => {
  it("toma el corte que deja el renglón más largo lo más corto posible", () => {
    expect(twoLinesWidthEm("Tala Ana")).toBe(displayWidthEm("Tala"))
    // Las palabras se reparten 2+1: la mitad del ancho total no alcanza.
    const name = "Tala Guayacanes Algarrobo"
    expect(twoLinesWidthEm(name)).toBe(displayWidthEm("Tala Guayacanes"))
    expect(twoLinesWidthEm(name)).toBeGreaterThan(displayWidthEm(name) / 2)
  })

  it("con una sola palabra es el ancho entero", () => {
    expect(twoLinesWidthEm("Guayacán")).toBe(displayWidthEm("Guayacán"))
  })
})

describe("displayWidthEm", () => {
  it("suma el ancho de cada letra, sin distinguir mayúsculas ni tildes", () => {
    expect(displayWidthEm("open")).toBe(1.769)
    expect(displayWidthEm("Peñá")).toBe(displayWidthEm("PENA"))
    expect(displayWidthEm("")).toBe(0)
  })

  it("una letra que no conoce ocupa lugar", () => {
    expect(displayWidthEm("ß")).toBeGreaterThan(0)
  })
})

describe("titleLines", () => {
  it.each([
    ["Belgrado Open", ["Belgrado", "Open"]],
    ["Masters de Monte Carlo", ["Masters de Monte", "Carlo"]],
    ["  Wimbledon ", ["Wimbledon"]],
  ])("%s", (name, lines) => {
    expect(titleLines(name)).toEqual(lines)
  })
})

describe("titleLayout", () => {
  it("dos renglones cortos: los datos van al lado del segundo", () => {
    const layout = titleLayout("Belgrado Open")
    expect(layout.dataBelow).toBe(false)
    expect(layout.wideEm).toBe(displayWidthEm("Belgrado"))
    expect(layout.narrowEm).toBe(displayWidthEm("Belgrado"))
  })

  it("el segundo renglón cuenta con su sangría en escritorio y sin ella en el celular", () => {
    const layout = titleLayout("US Open")
    expect(layout.wideEm).toBeCloseTo(1.02 + displayWidthEm("Open"))
    expect(layout.narrowEm).toBe(displayWidthEm("Open"))
  })

  it("una sola palabra o un nombre muy ancho: los datos van debajo", () => {
    expect(titleLayout("Wimbledon").dataBelow).toBe(true)
    expect(titleLayout("Masters de Monte Carlo").dataBelow).toBe(true)
  })
})

describe("needsLongFlag", () => {
  it.each([
    [["Las", "finales"], false],
    [["Final", "Master"], false],
    [titleLines("Roland Garros"), false],
    [titleLines("Belgrado Open"), true],
    [titleLines("Wimbledon"), true],
  ])("%j: %s", (lines, long) => {
    expect(needsLongFlag(lines)).toBe(long)
  })
})

describe("roundLines", () => {
  it("parte la ronda en dos renglones", () => {
    expect(roundLines("Semifinales")).toEqual(["Semi", "finales"])
    expect(roundLines("16avos de final")).toEqual(["16avos", "de final"])
    expect(roundLines("Final")).toEqual(["Final"])
  })
})
