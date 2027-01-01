import { describe, expect, it } from "vitest"
import { instancia } from "@/lib/players/history/adapters/shared"
import type { Contexto, HistorialJugador, Logro, Partido } from "@/lib/players/history/types"
import type { ProfileDirectory } from "../links"
import {
  bestRankingPlace,
  matchGroups,
  parseProfileFilter,
  playedCategories,
  profileFilters,
  recordRows,
  rivalRows,
  titlesSection,
} from "../view"

// Datos ficticios.
const directory: ProfileDirectory = new Map([
  ["yo", { slug: "aromo-ana", name: "Aromo Ana" }],
  ["b", { slug: "boldo-bea", name: "Boldo Bea" }],
  ["c", { slug: "ceibo-cira", name: "Ceibo Cira" }],
])
const base: Contexto = {
  competencia: "circuito",
  modalidad: "single",
  torneo: { id: "t1", nombre: "Miami Open", anio: 2027 },
  categoria: { id: "c1", nombre: "Damas Segunda" },
  cuadro: "principal",
  instancia: instancia("cuartos", "Cuartos de final"),
  fecha: { valor: "2027-03-13", precision: "dia" },
}
const match = (id: string, over: Partial<Partido> = {}): Partido => ({
  ...base,
  id,
  ladoPropio: [{ playerId: "yo", nombre: "Ana Aromo" }],
  ladoRival: [{ playerId: "b", nombre: "Bea Boldo" }],
  marcador: "6-4 3-6 10-8",
  posicionEnMarcador: 1,
  secuencia: { ronda: null, posicion: null },
  resultado: "ganado",
  esWO: false,
  marcadorIncompleto: false,
  ...over,
})
const title = (tipo: Logro["tipo"], over: Partial<Logro> = {}): Logro => ({ ...base, tipo, porEquipo: false, ...over })
const history = (over: Partial<HistorialJugador>): HistorialJugador => ({ partidos: [], logros: [], rondas: [], ...over })
const owner = { id: "yo", slug: "aromo-ana" }
const groupsOf = (partidos: Partido[], filter = {}) => matchGroups(partidos, owner, filter, directory)
const only = (over: Partial<Partido>) => groupsOf([match("m", over)]).groups[0].matches[0]

const liga = { competencia: "liga" as const, torneo: { id: "l", nombre: "Liga Invierno 2026", anio: 2026 }, categoria: { id: "mb", nombre: "Mixto B" } }
const interparque = { competencia: "interparque" as const, torneo: { id: "i", nombre: "4ta edición", anio: 2026 }, categoria: null }

describe("filtros en la URL", () => {
  it("un valor que no existe es como no filtrar", () => {
    expect(parseProfileFilter({ mod: "dobles", comp: "master" })).toEqual({ mod: "dobles", comp: "master" })
    expect(parseProfileFilter({ mod: "triples", comp: "toString" })).toEqual({})
    expect(parseProfileFilter({ mod: ["single"], comp: ["liga"] })).toEqual({})
  })

  it("cada opción conserva lo elegido en el otro grupo", () => {
    const { modality, competition } = profileFilters("aromo-ana", { mod: "single", comp: "liga" })
    expect(modality.map((o) => o.href)).toEqual([
      "/jugadores/aromo-ana?comp=liga",
      "/jugadores/aromo-ana?mod=single&comp=liga",
      "/jugadores/aromo-ana?mod=dobles&comp=liga",
    ])
    expect(competition[0].href).toBe("/jugadores/aromo-ana?mod=single")
    expect([...modality, ...competition].filter((o) => o.current).map((o) => o.label)).toEqual(["Single", "Liga"])
  })

  it("Master junta Mid Master y Final Master", () => {
    const all = [match("1"), match("2", { competencia: "mid-master" }), match("3", { competencia: "final-master" }), match("4", liga)]
    expect(groupsOf(all, { comp: "master" }).count).toBe(2)
    expect(groupsOf(all, { comp: "circuito" }).count).toBe(1)
    expect(groupsOf(all, { mod: "dobles" })).toEqual({ count: 0, groups: [] })
    expect(groupsOf(all).count).toBe(4)
  })
})

describe("encabezado", () => {
  it("categorías del Circuito de los últimos 12 meses con actividad; la Liga, solo si no hay", () => {
    const at = (valor: string, nombre: string) => ({ ...base, categoria: { id: nombre, nombre }, fecha: { valor, precision: "mes" as const } })
    const rondas = [at("2025-03", "Damas Cuarta"), at("2026-11", "Damas Tercera"), at("2027-03", "Damas Segunda"), { ...base, ...liga }]
    expect(playedCategories(history({ rondas }))).toEqual(["Single Damas Segunda", "Single Damas Tercera"])
    expect(playedCategories(history({ rondas: [{ ...base, ...liga }] }))).toEqual(["Mixto B"])
    expect(playedCategories(history({}))).toEqual([])
  })

  it("Ranking: el mejor puesto y, a igual puesto, el de más puntos", () => {
    const place = (slug: string, name: string, position: number, points: number) => ({ category: { slug, name, type: "single" as const }, position, points })
    const places = [place("x", "Damas Tercera", 9, 900), place("y", "Damas Segunda", 6, 100), place("z", "Damas Primera", 6, 200)]
    expect(bestRankingPlace(places, 2027)).toEqual({
      text: "6.º en el Ranking de Single Damas Primera",
      href: "/circuito-del-parque/ranking?categoria=z",
    })
    expect(bestRankingPlace([], 2027)).toBeNull()
  })
})

describe("títulos y finales", () => {
  it("títulos, finales y, aparte, el repechaje, que no es título", () => {
    const logros = [title("campeon_repechaje"), title("finalista"), title("subcampeon"), title("campeon")]
    const section = titlesSection(history({ logros }))!
    expect(section.heading).toBe("Títulos y finales")
    expect(section.rows.map((r) => r.label).sort()).toEqual(["Campeona", "Finalista", "Ganadora del repechaje", "Subcampeona"])
    expect(section.rows[0]).toEqual({ label: "Campeona", name: "Miami Open", year: "2027", category: "Single Damas Segunda", isTitle: true })
    expect(section.rows.at(-1)!.label).toBe("Ganadora del repechaje")
    expect(section.rows.filter((r) => r.isTitle)).toHaveLength(1)
  })

  it("una persona sale igual en todas las filas: femenino si jugó alguna categoría de Damas", () => {
    const mixed = { categoria: { id: "mx", nombre: "Mixto Intermedia" }, modalidad: "dobles" as const }
    const logros = [title("campeon", mixed), title("subcampeon", mixed), title("campeon_repechaje", mixed)]
    const labels = (over: Partial<HistorialJugador>) => titlesSection(history({ logros, ...over }))!.rows.map((r) => r.label)
    const womens = ["Campeona", "Subcampeona", "Ganadora del repechaje"]
    expect(labels({ partidos: [match("1")] })).toEqual(womens)
    expect(labels({ rondas: [base] })).toEqual(womens)
    expect(labels({ partidos: [match("1", mixed)] })).toEqual(["Campeón", "Subcampeón", "Ganador del repechaje"])
  })

  it("el año no se repite si ya está en el nombre", () => {
    const { rows } = titlesSection(history({ logros: [title("campeon", liga), title("finalista", interparque)] }))!
    expect(rows.map((r) => [r.name, r.year, r.category])).toEqual([
      ["Liga Invierno", "2026", "Mixto B"],
      ["Interparque, 4ta edición", "2026", ""],
    ])
  })

  it("sin títulos ni finales, la mejor ronda; una fecha de la Liga no es una ronda", () => {
    const rondas = [{ ...base, ...liga, instancia: instancia("fecha", "Fecha 3") }, base]
    expect(titlesSection(history({ rondas }))).toEqual({
      heading: "Mejor resultado",
      rows: [{ label: "Mejor resultado", name: "Cuartos de final", year: "Miami Open 2027", category: "Single Damas Segunda", isTitle: false }],
    })
    expect(titlesSection(history({ rondas: rondas.slice(0, 1) }))).toBeNull()
  })
})

describe("récord y rivales", () => {
  it("total, single y dobles", () => {
    expect(recordRows([match("1"), match("2", { resultado: "perdido", modalidad: "dobles" })])).toEqual([
      { label: "Total", won: 1, lost: 1 },
      { label: "Single", won: 1, lost: 0 },
      { label: "Dobles", won: 0, lost: 1 },
    ])
  })

  it("rivales más frecuentes, con el nombre de su ficha y hasta cuatro", () => {
    const against = (id: string, playerId: string | null) => match(id, { ladoRival: [{ playerId, nombre: `Rival ${playerId}` }] })
    const rows = rivalRows([against("1", "b"), against("2", "b"), ...["c", "d", "e", "f"].map((id) => against(id, id)), against("x", null)], owner, directory)
    expect(rows).toHaveLength(4)
    expect(rows[0]).toEqual({ id: "b", name: "Boldo Bea", href: "/jugadores/aromo-ana/vs/boldo-bea", matches: 2, won: 2, lost: 0 })
  })
})

describe("un partido del historial", () => {
  it("el marcador se ve desde el jugador", () => {
    expect(only({}).sets).toEqual(["6-4", "3-6", "10-8"])
    expect(only({ posicionEnMarcador: 2, resultado: "perdido" }).sets).toEqual(["4-6", "6-3", "8-10"])
    expect(only({ marcador: "" }).sets).toEqual([])
  })

  it("un rival con ficha lleva al cara a cara entre los dos (J1); sin ficha, solo el nombre; el compañero, sin enlace", () => {
    const row = only({
      modalidad: "dobles",
      ladoPropio: [{ playerId: "c", nombre: "Cira" }, { playerId: "yo", nombre: "Ana" }],
      ladoRival: [{ playerId: "b", nombre: "Bea" }, { playerId: null, nombre: "Drago Delia" }],
    })
    expect(row.rivals).toEqual([{ name: "Boldo Bea", href: "/jugadores/aromo-ana/vs/boldo-bea" }, { name: "Drago Delia", href: null }])
    expect(row.partner).toBe("Ceibo Cira")
    expect(only({}).partner).toBeNull()
  })

  it("ronda y fecha; sin día cargado, mes y año, sin inventar el día (H10)", () => {
    expect(only({}).where).toBe("Cuartos · Sáb 13 mar 2027")
    expect(only({ fecha: { valor: "2026-11", precision: "mes", orden: "2026-11-30" } }).where).toBe("Cuartos · Noviembre 2026")
    expect(only({ fecha: { valor: "2026", precision: "anio", orden: "2026-10-04" } }).where).toBe("Cuartos · 2026")
    expect(only({ instancia: instancia("sin_determinar", "Sin determinar") }).where).toBe("Sáb 13 mar 2027")
  })

  it("aclara el repechaje y marca el retiro", () => {
    expect(only({ cuadro: "repechaje", instancia: instancia("final", "Final") }).where).toBe("Repechaje, final · Sáb 13 mar 2027")
    expect(only({ conRetiro: true }).retired).toBe(true)
    expect(only({}).retired).toBe(false)
  })

  it("por torneo y categoría, en el orden en que llegan", () => {
    const { groups } = groupsOf([match("1"), match("2", interparque), match("3", liga), match("4")])
    expect(groups.map((g) => [g.competition, g.tournament, g.category, g.matches.length])).toEqual([
      ["Circuito", "Miami Open 2027", "Single Damas Segunda", 2],
      ["Interparque", "Interparque, 4ta edición", "", 1],
      ["Liga", "Liga Invierno 2026", "Mixto B", 1],
    ])
  })
})
