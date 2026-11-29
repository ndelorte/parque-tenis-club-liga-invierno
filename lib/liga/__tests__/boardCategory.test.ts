import { describe, expect, it } from "vitest"
import { pickBoardCategory } from "../boardCategory"

const slugs = ["caballeros-a", "damas-a", "mixto-b"]

describe("pickBoardCategory", () => {
  it("usa la categoría pedida si existe en la edición", () => {
    expect(pickBoardCategory("damas-a", slugs)).toBe("damas-a")
  })
  it("sin pedida, o con una que no existe, queda la primera", () => {
    expect(pickBoardCategory(null, slugs)).toBe("caballeros-a")
    expect(pickBoardCategory(undefined, slugs)).toBe("caballeros-a")
    expect(pickBoardCategory("", slugs)).toBe("caballeros-a")
    expect(pickBoardCategory("otra", slugs)).toBe("caballeros-a")
  })
  it("sin categorías devuelve vacío", () => {
    expect(pickBoardCategory("damas-a", [])).toBe("")
  })
})
