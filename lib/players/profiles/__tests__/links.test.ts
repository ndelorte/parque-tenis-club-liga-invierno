import { describe, expect, it } from "vitest"
import { nameLinks, rivalSearchPath, withProfiles, withRowLinks, type ProfileDirectory } from "../links"

const ana = { slug: "alamo-ana", name: "Álamo Ana" }
const bea = { slug: "del-boldo-bea", name: "Del Boldo Bea" }
const cira = { slug: "alamo-cira", name: "Álamo Cira" }
const directory: ProfileDirectory = new Map([["a", ana], ["b", bea], ["c", cira]])

describe("enlaces de los nombres (J4)", () => {
  it("apagados: los datos quedan como estaban, sin campos nuevos", () => {
    const entrants = [{ id: "1", player_id: "a", player_2_id: null }]
    expect(withProfiles(entrants, null, false)).toEqual(entrants)
    expect(Object.keys(withProfiles(entrants, null, false)[0])).not.toContain("profiles")
    expect(Object.keys(withRowLinks([{ id: "a" }], null)[0])).toEqual(["id"])
    expect(nameLinks("Álamo Ana", undefined)).toBeUndefined()
  })

  it("single: el nombre va al perfil de su ficha, aunque esté escrito distinto", () => {
    const [entrant, unlinked] = withProfiles([{ player_id: "a" }, { player_id: null }], directory, false)
    expect(nameLinks("Ana Alamos", entrant.profiles)).toEqual(["/jugadores/alamo-ana"])
    expect(nameLinks("Álamo Ana", unlinked.profiles)).toBeUndefined()
  })

  it("dobles: cada nombre al suyo, con nombre completo o apellido y en cualquier orden", () => {
    const own = ["/jugadores/alamo-ana", "/jugadores/del-boldo-bea"]
    expect(nameLinks("Álamo Ana / Del Boldo Bea", [ana, bea])).toEqual(own)
    expect(nameLinks("Alamo / Boldo", [ana, bea])).toEqual(own)
    expect(nameLinks("Del Boldo / Álamo", [ana, bea])).toEqual(own.toReversed())
    // Mismo apellido: se respeta el orden de las fichas.
    expect(nameLinks("Álamo / Álamo", [ana, cira])).toEqual(["/jugadores/alamo-ana", "/jugadores/alamo-cira"])
  })

  it("dobles: un nombre de pila que también es apellido no lleva los dos nombres a la misma ficha", () => {
    const garcia = { slug: "garcia-martin", name: "García Martín" }
    const martin = { slug: "martin-pedro", name: "Martín Pedro" }
    const own = ["/jugadores/martin-pedro", "/jugadores/garcia-martin"]
    expect(nameLinks("Martín / García", [garcia, martin])).toEqual(own)
    expect(nameLinks("Martín / García", [martin, garcia])).toEqual(own)
    // Ningún orden cierra y los dos coinciden con la misma: no se sabe cuál es.
    expect(nameLinks("Martín / García", [garcia, bea])).toBeUndefined()
    expect(nameLinks("Martín / García", [garcia, undefined])).toBeUndefined()
    // Ningún orden cierra, pero uno de los dos es inconfundible.
    expect(nameLinks("Ceibo / Boldo", [ana, bea])).toEqual([null, "/jugadores/del-boldo-bea"])
    expect(nameLinks("Álamo / Ceibo", [ana, cira])).toBeUndefined()
  })

  it("dobles: el que no coincide con ninguna ficha no enlaza", () => {
    expect(nameLinks("Álamo Ana / A confirmar", [ana, undefined])).toEqual(["/jugadores/alamo-ana", null])
    expect(nameLinks("Ceibo / Drago", [ana, bea])).toBeUndefined()
    // Pareja importada sin separar: no se sabe quién es quién.
    expect(nameLinks("Álamo Boldo", [ana, undefined])).toBeUndefined()
  })

  it("buscador del cara a cara: lo escrito va en la dirección", () => {
    expect(rivalSearchPath("alamo-ana")).toBe("/jugadores/alamo-ana/vs")
    expect(rivalSearchPath("alamo-ana", "ñire & co")).toBe("/jugadores/alamo-ana/vs?rival=%C3%B1ire+%26+co")
  })

  it("filas del Ranking: por el id del jugador", () => {
    expect(withRowLinks([{ id: "b" }, { id: "x" }], directory)).toEqual([{ id: "b", links: ["/jugadores/del-boldo-bea"] }, { id: "x" }])
  })
})
