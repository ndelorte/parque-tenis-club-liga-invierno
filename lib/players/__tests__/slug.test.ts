import { describe, expect, it } from "vitest"
import { nextAvailableSlug, slugifyPlayerName } from "../slug"

// Tabla de casos compartida: la función SQL public.slugify_player_name
// (supabase/migrations/024_jugadores_identidad_estable.sql) tiene que dar lo
// mismo para cada entrada.
const CASES: ReadonlyArray<[name: string, slug: string]> = [
  ["Pérez Juan", "perez-juan"],
  ["Juan Pérez", "juan-perez"], // respeta el orden de las palabras
  ["Muñoz Iñaki", "munoz-inaki"],
  ["ÑANDÚ Águeda", "nandu-agueda"],
  ["Güemes Agustín", "guemes-agustin"],
  ["Pe\u0301rez Juan", "perez-juan"], // tilde ya descompuesta
  ["  DE   LA   Fuente \t Ana  ", "de-la-fuente-ana"],
  ["O'Brien, María-José (h)", "o-brien-maria-jose-h"],
  ["--Gómez -- Ana--", "gomez-ana"],
  ["Jugador 2", "jugador-2"],
  ["Søren Weiß", "s-ren-wei"], // letras que no se descomponen: separador
  ["", "jugador"],
  ["   ", "jugador"],
  ["¿¡!?", "jugador"],
]

describe("slugifyPlayerName", () => {
  it.each(CASES)("%j -> %s", (name, slug) => {
    expect(slugifyPlayerName(name)).toBe(slug)
  })
})

describe("nextAvailableSlug", () => {
  it("sin choque devuelve la base", () => {
    expect(nextAvailableSlug("perez-juan", [])).toBe("perez-juan")
  })

  it("homónimos: -2, -3, ...", () => {
    const taken = new Set<string>()
    for (const name of ["Pérez Juan", "Perez Juan", "PÉREZ  JUAN"]) {
      taken.add(nextAvailableSlug(slugifyPlayerName(name), taken))
    }
    expect([...taken]).toEqual(["perez-juan", "perez-juan-2", "perez-juan-3"])
  })

  it("ocupa el primer hueco libre", () => {
    expect(nextAvailableSlug("ana", ["ana", "ana-3"])).toBe("ana-2")
  })
})
