import { describe, expect, it } from "vitest"
import { pickPanelFinalMasterEdition } from "../currentEdition"
import { masterCategoryPath, masterSlug, panelMasterKind } from "../kinds"

const ed = (slug: string, year: number, status = "finished") => ({ slug, year, status })

describe("qué Master se arma desde el panel", () => {
  it.each([
    ["final-master-2026", 2026, "final"],
    ["final-master-2027", 2027, "final"],
    ["mid-master-2027", 2027, "mid"],
    ["mid-master-2026", 2026, null], // se cargó por fuera
    ["otro-2027", 2027, null],
  ])("%s", (slug, year, kind) => {
    expect(panelMasterKind({ slug, year })).toBe(kind)
  })

  it("el Mid Master del panel es el de 2027 en adelante, no el de 2026", () => {
    const options = { override: null, arYear: 2027 }
    expect(pickPanelFinalMasterEdition([ed("mid-master-2026", 2026), ed("final-master-2027", 2027)], options, "mid")).toBeNull()
    expect(pickPanelFinalMasterEdition([ed("mid-master-2026", 2026), ed("mid-master-2027", 2027, "upcoming")], options, "mid")?.year).toBe(2027)
    expect(pickPanelFinalMasterEdition([ed("mid-master-2027", 2027)], { override: null, arYear: 2028 }, "mid")?.year).toBe(2027)
  })

  it("slugs y páginas", () => {
    expect(masterSlug("mid", 2027)).toBe("mid-master-2027")
    expect(masterCategoryPath("mid", "x")).toBe("/panel-circuito/categorias/x")
    expect(masterCategoryPath("final", "x")).toBe("/panel-circuito/final-master/x")
  })
})
