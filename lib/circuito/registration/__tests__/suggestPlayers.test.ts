import { describe, expect, it } from "vitest"
import { MAX_SUGGESTIONS, suggestPlayers } from "../suggestPlayers"

const players = (...names: string[]) => names.map((displayName) => ({ id: displayName, displayName }))
const names = (written: string, ...known: string[]) => suggestPlayers(players(...known), written).players.map((p) => p.displayName)

describe("fichas sugeridas para una inscripción", () => {
  it("primero la que se llama igual, aunque lo hayan escrito al revés y sin tildes", () => {
    expect(names("Martín Salas", "Salas Martina", "Quiroga Tomas", "Salas Martin")).toEqual(["Salas Martin", "Salas Martina"])
  })

  it(`no más de ${MAX_SUGGESTIONS}`, () => {
    expect(names("Salas Martin", "Salas Martina", "Salas Martino", "Salas Martini", "Salas Martins", "Salas Martin")).toHaveLength(MAX_SUGGESTIONS)
  })

  it("sin ninguna parecida no sugiere nada", () => {
    expect(names("Zutano Desconocido", "Salas Martin")).toEqual([])
    expect(names("", "Salas Martin")).toEqual([])
  })

  it("con el apellido solo sugiere si coinciden pocos", () => {
    expect(names("Rivas", "Rivas Juan", "Salas Martin")).toEqual(["Rivas Juan"])
    expect(names("Rivas", "Rivas Juan", "Rivas Ana", "Rivas Luz", "Rivas Leo")).toEqual([])
  })

  it("distingue que haya demasiadas parecidas de que no haya ninguna", () => {
    const tooMany = (written: string, ...known: string[]) => suggestPlayers(players(...known), written).tooMany
    expect(tooMany("Rivas", "Rivas Juan", "Rivas Ana", "Rivas Luz", "Rivas Leo")).toBe(true)
    expect(tooMany("Rivas", "Rivas Juan", "Rivas Ana", "Rivas Luz")).toBe(false)
    expect(tooMany("Rivas", "Salas Martin")).toBe(false)
    expect(tooMany("Zutano Desconocido", "Salas Martin")).toBe(false)
  })
})
