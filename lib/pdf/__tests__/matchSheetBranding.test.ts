import { describe, it, expect } from "vitest"
import { getMatchSheetBranding } from "../matchSheetBranding"

describe("getMatchSheetBranding", () => {
  it("Liga de Verano 2026: título 26/27 y logo de verano", () => {
    expect(getMatchSheetBranding({ name: "Liga de Verano", slug: "liga-verano-2026-2027", season: 2026 })).toEqual({
      title: "Liga de Verano 26/27",
      logoFile: "logoligaverano.png",
    })
  })
  it("Liga de Invierno 2026: título 2026 y logo de invierno", () => {
    expect(getMatchSheetBranding({ name: "Liga de Invierno", slug: "liga-invierno-2026", season: 2026 })).toEqual({
      title: "Liga de Invierno 2026",
      logoFile: "logoligadeinvierno.png",
    })
  })
  it("torneo con slug desconocido: sin logo; sin torneo: título genérico", () => {
    expect(getMatchSheetBranding({ name: "Otra Liga", slug: "otra", season: 2027 })).toEqual({ title: "Otra Liga 2027", logoFile: null })
    expect(getMatchSheetBranding(null)).toEqual({ title: "Liga Parque Tenis Club", logoFile: null })
  })
})
