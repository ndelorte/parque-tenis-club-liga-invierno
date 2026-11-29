import { describe, it, expect } from "vitest"
import { modeFromSearch } from "../categoryMode"

describe("modeFromSearch", () => {
  const both = { single: 3, dobles: 4 }
  it("lee ?modo= cuando hay categorías de esa modalidad", () => {
    expect(modeFromSearch("?modo=dobles", both)).toBe("dobles")
    expect(modeFromSearch("?modo=single", both)).toBe("single")
    expect(modeFromSearch("?x=1&modo=dobles", both)).toBe("dobles")
  })
  it("null si falta, es inválido o esa modalidad no tiene categorías", () => {
    expect(modeFromSearch("", both)).toBeNull()
    expect(modeFromSearch("?modo=otra", both)).toBeNull()
    expect(modeFromSearch("?modo=dobles", { single: 3, dobles: 0 })).toBeNull()
    expect(modeFromSearch("?modo=single", { single: 0, dobles: 2 })).toBeNull()
  })
})
