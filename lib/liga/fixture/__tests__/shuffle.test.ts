import { describe, it, expect } from "vitest"
import { moveItem, shuffle } from "../shuffle"

describe("shuffle", () => {
  it("devuelve los mismos elementos sin modificar la lista original", () => {
    const items = ["a", "b", "c", "d", "e"]
    const copy = [...items]
    const result = shuffle(items)
    expect(items).toEqual(copy)
    expect([...result].sort()).toEqual(copy)
  })

  it("es determinista con un random inyectado", () => {
    const seq = [0.1, 0.9, 0.5, 0.3]
    const mk = () => {
      let i = 0
      return () => seq[i++ % seq.length]
    }
    expect(shuffle(["a", "b", "c", "d", "e"], mk())).toEqual(shuffle(["a", "b", "c", "d", "e"], mk()))
  })

  it("con una lista de 0 o 1 elementos no falla", () => {
    expect(shuffle([])).toEqual([])
    expect(shuffle(["a"])).toEqual(["a"])
  })
})

describe("moveItem", () => {
  it("sube y baja un elemento", () => {
    expect(moveItem(["a", "b", "c"], 1, -1)).toEqual(["b", "a", "c"])
    expect(moveItem(["a", "b", "c"], 1, 1)).toEqual(["a", "c", "b"])
  })

  it("no se sale de la lista", () => {
    expect(moveItem(["a", "b", "c"], 0, -1)).toEqual(["a", "b", "c"])
    expect(moveItem(["a", "b", "c"], 2, 1)).toEqual(["a", "b", "c"])
    expect(moveItem(["a", "b", "c"], 5, 1)).toEqual(["a", "b", "c"])
  })

  it("no modifica la lista original", () => {
    const items = ["a", "b", "c"]
    moveItem(items, 0, 1)
    expect(items).toEqual(["a", "b", "c"])
  })
})
