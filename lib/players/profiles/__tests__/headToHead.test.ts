import { describe, expect, it } from "vitest"
import { instancia } from "@/lib/players/history/adapters/shared"
import type { Partido } from "@/lib/players/history/types"
import { canonicalHeadToHead, headToHead, parseRivalQuery, RIVALS_LISTED, searchRivals, type Contender } from "../headToHead"
import type { ProfileDirectory } from "../links"

// Datos ficticios.
const contender = (id: string, last_name: string, first_name: string): Contender => ({
  id, last_name, first_name, display_name: `${last_name} ${first_name}`, slug: `${last_name}-${first_name}`.toLowerCase(),
})
const ana = contender("a", "Aromo", "Ana")
const bea = contender("b", "Boldo", "Bea")
const directory: ProfileDirectory = new Map([ana, bea, contender("c", "Ceibo", "Cira")].map((p) => [p.id, { slug: p.slug, name: p.display_name }]))

const match = (id: string, over: Partial<Partido> = {}): Partido => ({
  id,
  competencia: "circuito",
  modalidad: "single",
  torneo: { id: "t", nombre: "Miami Open", anio: 2027 },
  categoria: { id: "k", nombre: "Damas Segunda" },
  cuadro: "principal",
  instancia: instancia("cuartos", "Cuartos de final"),
  fecha: { valor: "2027-03-13", precision: "dia" },
  ladoPropio: [{ playerId: "a", nombre: "Ana" }],
  ladoRival: [{ playerId: "b", nombre: "Bea" }],
  marcador: "6-4 3-6 10-8",
  posicionEnMarcador: 1,
  secuencia: { ronda: null, posicion: null },
  resultado: "ganado",
  esWO: false,
  marcadorIncompleto: false,
  ...over,
})
const doubles = (over: Partial<Partido> = {}) =>
  match("d", {
    modalidad: "dobles",
    ladoPropio: [{ playerId: "c", nombre: "Cira" }, { playerId: "a", nombre: "Ana" }],
    ladoRival: [{ playerId: null, nombre: "Drago Delia" }, { playerId: "b", nombre: "Bea" }],
    ...over,
  })
const view = (partidos: Partido[], player = ana, rival = bea) => headToHead(partidos, player, rival, directory)
const results = (won: number, lost: number) => [
  ...Array.from({ length: won }, (_, i) => match(`g${i}`)),
  ...Array.from({ length: lost }, (_, i) => match(`p${i}`, { resultado: "perdido" })),
]

describe("cara a cara (J3)", () => {
  it("frase de resumen: nombra a quien ganó más", () => {
    const summary = (won: number, lost: number) => view(results(won, lost)).summary
    expect(summary(3, 1)).toBe("Aromo Ana ganó 3 de los 4 cruces.")
    expect(summary(1, 3)).toBe("Boldo Bea ganó 3 de los 4 cruces.")
    expect(summary(2, 0)).toBe("Aromo Ana ganó los 2 cruces.")
    expect(summary(0, 5)).toBe("Boldo Bea ganó los 5 cruces.")
    expect(summary(1, 0)).toBe("Aromo Ana ganó el único cruce.")
    expect(summary(0, 1)).toBe("Boldo Bea ganó el único cruce.")
    expect(summary(2, 2)).toBe("Están iguales: 2 cruces ganados cada uno.")
    expect(summary(1, 1)).toBe("Están iguales: 1 cruce ganado cada uno.")
  })

  it("primer cruce: sin partidos no hay último cruce", () => {
    const against = match("1", { ladoRival: [{ playerId: "c", nombre: "Cira" }] })
    expect(view([against])).toMatchObject({ total: { won: 0, lost: 0 }, summary: "Todavía no se cruzaron.", last: null, meetings: [] })
  })

  it("cuenta cada vez que estuvieron en lados opuestos; ni como compañeros ni por W.O.", () => {
    const together = match("j", { modalidad: "dobles", ladoPropio: [{ playerId: "a", nombre: "" }, { playerId: "b", nombre: "" }], ladoRival: [{ playerId: "c", nombre: "" }] })
    const { total, split, meetings } = view([match("1"), doubles({ resultado: "perdido" }), together, match("w", { esWO: true })])
    expect(total).toMatchObject({ won: 1, lost: 1 })
    expect(split).toEqual([{ label: "Single", won: 1, lost: 0 }, { label: "Dobles", won: 0, lost: 1 }])
    expect(meetings).toHaveLength(2)
  })

  it("del más nuevo al más viejo; el último cruce, con mes y año aunque se sepa el día", () => {
    const old = match("v", { fecha: { valor: "2026-06", precision: "mes", orden: "2026-06-30" } })
    const { last, meetings } = view([old, match("n")])
    expect(meetings.map((m) => m.id)).toEqual(["n", "v"])
    expect(last).toBe("Marzo 2027")
    expect(view([old]).last).toBe("Junio 2026")
    expect(view([match("a", { fecha: { valor: "2026", precision: "anio" } })]).last).toBe("2026")
  })

  it("una fila: quién ganó, torneo, marcador desde el primero, categoría, ronda y fecha", () => {
    const [row] = view([match("1", { posicionEnMarcador: 2, resultado: "perdido", conRetiro: true })]).meetings
    expect(row).toEqual({
      id: "1",
      won: false,
      label: "Aromo perdió",
      tournament: "Miami Open 2027",
      people: null,
      sets: ["4-6", "6-3", "8-10"],
      retired: true,
      where: "Single Damas Segunda · Cuartos · Sáb 13 mar 2027",
    })
  })

  it("sin día cargado va el mes (H10), y el repechaje se aclara (D5)", () => {
    const [row] = view([match("1", { cuadro: "repechaje", fecha: { valor: "2026-11", precision: "mes" } })]).meetings
    expect(row.where).toBe("Single Damas Segunda · Repechaje, cuartos · Noviembre 2026")
  })

  it("en dobles, el compañero de cada uno; el rival va primero", () => {
    expect(view([doubles()]).meetings[0].people).toBe("con Ceibo Cira contra Boldo Bea y Drago Delia")
    expect(view([doubles({ ladoPropio: [{ playerId: "a", nombre: "Ana" }] })]).meetings[0].people).toBe("contra Boldo Bea y Drago Delia")
  })

  it("con el mismo apellido, la etiqueta lleva el nombre", () => {
    const hermana = contender("b", "AROMO", "Bea")
    expect(view([match("1")], ana, hermana).meetings[0].label).toBe("Ana ganó")
    expect(view([match("1")]).meetings[0].label).toBe("Aromo ganó")
  })

  it("si un apellido contiene al otro por palabras completas, la etiqueta lleva el nombre", () => {
    const label = (own: string, other: string) =>
      view([match("1")], contender("a", own, "Ana"), contender("b", other, "Bea")).meetings[0].label
    expect(label("Aromo", "Aromo Monteagudo")).toBe("Ana ganó")
    expect(label("García López", "GARCIA")).toBe("Ana ganó")
    expect(label("Aromo", "Aromos")).toBe("Aromo ganó")
  })

  it("si también coincide el nombre de pila, la etiqueta lleva los dos", () => {
    const label = (player: Contender, rival: Contender) => view([match("1")], player, rival).meetings[0].label
    expect(label(contender("a", "García", "Juan"), contender("b", "García López", "JUAN"))).toBe("García Juan ganó")
    expect(label(contender("a", "García López", "Juan"), contender("b", "García", "Juan"))).toBe("García López Juan ganó")
    expect(label(contender("a", "García", "Juan"), contender("b", "García", "Juan Pablo"))).toBe("García Juan ganó")
  })

  it("las dos direcciones tienen la misma principal", () => {
    expect(canonicalHeadToHead("b", "a")).toBe("/jugadores/a/vs/b")
    expect(canonicalHeadToHead("a", "b")).toBe("/jugadores/a/vs/b")
  })
})

describe("buscador del cara a cara", () => {
  const profiles = ["Pérez Juan", "Pérez Ángela", "Ñandubay Juan"].map((name, i) => ({ slug: `s${i}`, name }))
  const names = (query: string) => searchRivals(profiles, parseRivalQuery(query)).found.map((p) => p.name)

  it("por apellido o nombre, sin mayúsculas ni tildes", () => {
    expect(names("PEREZ")).toEqual(["Pérez Ángela", "Pérez Juan"])
    expect(names("nandubay")).toEqual(["Ñandubay Juan"])
    expect(names("juan perez")).toEqual(["Pérez Juan"])
    expect(names("Pérez, Juan")).toEqual(["Pérez Juan"])
    expect(names("tala")).toEqual([])
    expect(names("   ")).toEqual([])
  })

  it("lo que no es un texto es como no buscar", () => {
    expect([undefined, ["a", "b"], "", " , "].map(parseRivalQuery)).toEqual(["", "", "", ""])
  })

  it("solo nombre y dirección, hasta un tope, y avisa si hay más", () => {
    const many = Array.from({ length: RIVALS_LISTED + 5 }, (_, i) => ({ slug: `x${i}`, name: `Tala ${i}`, id: "secreto" }))
    const { found, more } = searchRivals(many, "tala")
    expect(found).toHaveLength(RIVALS_LISTED)
    expect(more).toBe(true)
    expect(Object.keys(found[0])).toEqual(["slug", "name"])
    expect(searchRivals(many.slice(0, RIVALS_LISTED), "tala").more).toBe(false)
  })
})
