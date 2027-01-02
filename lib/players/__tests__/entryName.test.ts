import { describe, expect, it } from "vitest"
import { entryName } from "../entryName"

describe("entryName", () => {
  it("con las dos fichas arma la pareja y con una en single, el nombre solo", () => {
    expect(entryName("viejo", "Pérez Juan", "Gómez Luis")).toBe("Pérez Juan / Gómez Luis")
    expect(entryName("viejo", "Pérez Juan", null)).toBe("Pérez Juan")
  })

  it("conserva al compañero sin ficha, en su lugar", () => {
    expect(entryName("Rivas / Salas", "Rivas Pablo", null)).toBe("Rivas Pablo / Salas")
    expect(entryName("Ibarra/Lucio", "Ibarra Diego", null)).toBe("Ibarra Diego / Lucio")
    expect(entryName("Quiroga/Sandoval", null, "Sandoval Ana")).toBe("Quiroga / Sandoval Ana")
    expect(entryName("Viejo Ana / A confirmar", "Nuevo Ana", null)).toBe("Nuevo Ana / A confirmar")
  })

  it("si el otro lado está vacío queda solo el que se conoce", () => {
    expect(entryName("P. Sosa/", "Sosa Paula", null)).toBe("Sosa Paula")
  })

  it("sin fichas no cambia nada", () => {
    expect(entryName("Paz/Lucio", null, null)).toBeNull()
  })
})
