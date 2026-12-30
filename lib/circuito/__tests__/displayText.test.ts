import { describe, expect, it } from "vitest"
import { displayWidthEm, needsLongFlag, titleLayout, titleLines, roundLines } from "../displayText"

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
