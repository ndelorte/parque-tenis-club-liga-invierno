import { describe, expect, it } from "vitest"
import { wrapFocusIndex } from "../focusTrap"

describe("wrapFocusIndex", () => {
  it("da la vuelta en los extremos", () => {
    expect(wrapFocusIndex(8, 9, false)).toBe(0)
    expect(wrapFocusIndex(0, 9, true)).toBe(8)
  })

  it("en el medio deja que el navegador mueva el foco", () => {
    expect(wrapFocusIndex(0, 9, false)).toBeNull()
    expect(wrapFocusIndex(4, 9, false)).toBeNull()
    expect(wrapFocusIndex(4, 9, true)).toBeNull()
    expect(wrapFocusIndex(8, 9, true)).toBeNull()
  })

  it("con el foco en el panel mismo, Shift+Tab va al último", () => {
    expect(wrapFocusIndex(-1, 9, true)).toBe(8)
    expect(wrapFocusIndex(-1, 9, false)).toBeNull()
  })

  it("un solo control retiene el foco; sin controles no hace nada", () => {
    expect(wrapFocusIndex(0, 1, false)).toBe(0)
    expect(wrapFocusIndex(0, 1, true)).toBe(0)
    expect(wrapFocusIndex(-1, 0, false)).toBeNull()
  })
})
