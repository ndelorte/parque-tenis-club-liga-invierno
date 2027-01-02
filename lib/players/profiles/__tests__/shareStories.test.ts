import { readdirSync, readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { instancia } from "@/lib/players/history/adapters/shared"
import type { Contexto, HistorialJugador, Logro, Partido } from "@/lib/players/history/types"
import type { ProfileDirectory } from "../links"
import { headToHeadStory, summaryStory, titleStories } from "../shareStories"
import type { RankingPlace } from "../view"

// Datos ficticios.
const ana = { id: "a", display_name: "Aromo Ana" }
const bea = { id: "b", display_name: "Boldo Bea" }
const directory: ProfileDirectory = new Map([["b", { slug: "boldo-bea", name: "Boldo Bea" }]])
const torneo = (id: string, nombre: string, anio = 2027) => ({ id, nombre, anio })
const base: Contexto = {
  competencia: "circuito",
  modalidad: "single",
  torneo: torneo("t", "Miami Open"),
  categoria: { id: "k", nombre: "Caballeros Segunda" },
  cuadro: "principal",
  instancia: instancia("final", "Final"),
  fecha: { valor: "2027-03-13", precision: "dia" },
}
const at = (day: string) => ({ fecha: { valor: day, precision: "dia" as const } })
const match = (id: string, over: Partial<Partido> = {}): Partido => ({
  ...base,
  id,
  ladoPropio: [{ playerId: "a", nombre: "Ana" }],
  ladoRival: [{ playerId: "b", nombre: "Bea" }],
  marcador: "6-3 3-6 [10-7]",
  posicionEnMarcador: 1,
  secuencia: { ronda: null, posicion: null },
  resultado: "ganado",
  esWO: false,
  marcadorIncompleto: false,
  ...over,
})
const title = (over: Partial<Logro> = {}): Logro => ({ ...base, tipo: "campeon", porEquipo: false, ...over })
const round = (over: Partial<Contexto> = {}): Contexto => ({ ...base, ...over })
const history = (over: Partial<HistorialJugador> = {}): HistorialJugador => ({ partidos: [], logros: [], rondas: [], ...over })
const place = (name: string, position: number): RankingPlace => ({ category: { slug: name, name, type: "single" }, position, points: 100 })

const cuartos = instancia("cuartos", "Cuartos de final")
const semi = instancia("semifinal", "Semifinales")

describe("resumen del jugador", () => {
  const all = { record: true, titles: true }
  const summary = (h: HistorialJugador, { places = [] as RankingPlace[], visible = all } = {}) => summaryStory(ana, 2027, h, places, visible)
  const season = history({
    partidos: [match("1"), match("2", { resultado: "perdido" }), match("w", { esWO: true }), match("v", { torneo: torneo("x", "Halle Open", 2026) })],
    logros: [title()],
    rondas: [
      round(),
      round({ torneo: torneo("au", "Australia Open"), instancia: semi, ...at("2027-01-20") }),
      round({ torneo: torneo("au", "Australia Open"), instancia: cuartos, ...at("2027-01-16") }),
      round({ torneo: torneo("rg", "Roland Garros"), instancia: cuartos, ...at("2027-05-20") }),
      round({ torneo: torneo("x", "Halle Open", 2026), instancia: semi }),
    ],
  })

  it("el año en curso: puesto, récord sin W.O., títulos y torneos, el que ganó primero", () => {
    expect(summary(season, { places: [place("Caballeros Tercera", 9), place("Caballeros Segunda", 6)] })).toEqual({
      kind: "summary",
      flag: "Temporada 2027",
      name: "Aromo Ana",
      category: "Single Caballeros Segunda",
      ranking: 6,
      record: { won: 1, lost: 1 },
      titles: 1,
      results: [
        { label: "Campeón", tournament: "Miami Open", isTitle: true },
        { label: "Cuartos", tournament: "Roland Garros", isTitle: false },
        { label: "Semifinal", tournament: "Australia Open", isTitle: false },
      ],
    })
  })

  it("sin puesto, sin títulos o sin partidos: ese dato no va, y la categoría es la última que jugó", () => {
    expect(summary(history({ rondas: [round({ instancia: cuartos })] }))).toMatchObject({
      category: "Single Caballeros Segunda",
      ranking: null,
      record: null,
      titles: null,
      results: [{ label: "Cuartos" }],
    })
  })

  it("sin nada en la temporada no hay imagen; con puesto en el Ranking, sí", () => {
    const old = history({ rondas: [round({ torneo: torneo("x", "Halle Open", 2026) })] })
    expect(summary(old)).toBeNull()
    expect(summary(old, { places: [place("Caballeros Segunda", 6)] })).toMatchObject({ ranking: 6, record: null, titles: null, results: [] })
  })

  it("lo que ocultó de su perfil no va (migración 040)", () => {
    const places = [place("Caballeros Segunda", 6)]
    expect(summary(season, { places, visible: { record: false, titles: true } })).toMatchObject({ record: null, titles: 1 })
    expect(summary(season, { places, visible: { record: true, titles: false } })).toMatchObject({ record: { won: 1, lost: 1 }, titles: null, results: [] })
    expect(summary(season, { visible: { record: false, titles: false } })).toBeNull()
  })

  it("ganar el repechaje no es un título: va la ronda del cuadro principal", () => {
    const story = summary(history({ logros: [title({ tipo: "campeon_repechaje" })], rondas: [round({ instancia: cuartos }), round({ cuadro: "repechaje" })] }))
    expect(story).toMatchObject({ titles: null, results: [{ label: "Cuartos", isTitle: false }] })
  })

  it("una fecha de la Liga no es una ronda, y cada torneo va una sola vez, hasta tres", () => {
    const liga = { competencia: "liga" as const, torneo: torneo("l", "Liga Invierno 2027"), instancia: instancia("fecha", "Fecha 3") }
    const rondas = ["1", "2", "3", "4"].map((n) => round({ torneo: torneo(n, `Torneo ${n}`), instancia: cuartos, ...at(`2027-0${n}-10`) }))
    const story = summary(history({ rondas: [round(liga), ...rondas, ...rondas] }))!
    expect(story.results.map((r) => r.tournament)).toEqual(["Torneo 4", "Torneo 3", "Torneo 2"])
  })

  it("femenino si jugó alguna categoría de Damas, aunque haya sido otro año", () => {
    const damas = round({ torneo: torneo("x", "Halle Open", 2026), categoria: { id: "d", nombre: "Damas Segunda" } })
    expect(summary(history({ logros: [title()], rondas: [damas] }))!.results[0].label).toBe("Campeona")
  })
})

describe("cara a cara", () => {
  it("marcador visto desde el primero y los tres cruces más nuevos", () => {
    const story = headToHeadStory(
      [
        match("1", at("2026-06-10")),
        match("2", { posicionEnMarcador: 2, resultado: "perdido", conRetiro: true }),
        match("3", { fecha: { valor: "2026-12", precision: "mes" }, marcador: "" }),
        match("4", { fecha: { valor: "2025", precision: "anio" } }),
        match("w", { esWO: true }),
      ],
      ana,
      bea,
    )
    expect(story).toEqual({
      kind: "headToHead",
      flag: "Cara a cara",
      names: ["Aromo Ana", "Boldo Bea"],
      tally: { won: 3, lost: 1 },
      meetings: [
        { date: "Mar 2027", tournament: "Miami Open", score: "3-6 6-3 7-10 Ret." },
        { date: "Dic 2026", tournament: "Miami Open", score: "" },
        { date: "Jun 2026", tournament: "Miami Open", score: "6-3 3-6 10-7" },
      ],
    })
    expect(headToHeadStory([match("4", { fecha: { valor: "2025", precision: "anio" } })], ana, bea)!.meetings[0].date).toBe("2025")
  })

  it("sin cruces no hay imagen", () => {
    expect(headToHeadStory([match("w", { esWO: true })], ana, bea)).toBeNull()
  })
})

describe("título", () => {
  const titles = (h: HistorialJugador) => titleStories(ana, h, directory)

  it("torneo y año, categoría y la final con el rival", () => {
    expect(titles(history({ logros: [title(), title({ tipo: "finalista" }), title({ tipo: "campeon_repechaje" })], partidos: [match("1", { instancia: semi }), match("2")] }))).toEqual([
      {
        kind: "title",
        flag: "Miami Open 2027",
        label: "Campeón",
        name: "Aromo Ana",
        category: "Single Caballeros Segunda",
        final: { rivals: ["Boldo Bea"], score: "6-3 3-6 10-7" },
      },
    ])
  })

  it("en dobles, los dos rivales", () => {
    const doubles = { modalidad: "dobles" as const, ladoRival: [{ playerId: "b", nombre: "Bea" }, { playerId: null, nombre: "Ceibo Cira" }] }
    expect(titles(history({ logros: [title({ modalidad: "dobles" })], partidos: [match("1", doubles)] }))[0].final!.rivals).toEqual(["Boldo Bea", "Ceibo Cira"])
  })

  it("ganada por W.O., sin final, o la de otra categoría o del repechaje: ni rival ni marcador", () => {
    const others = [
      match("1", { categoria: { id: "otra", nombre: "Caballeros Tercera" } }),
      match("2", { cuadro: "repechaje" }),
      match("3", { instancia: instancia("zona", "Todos contra todos") }),
    ]
    expect(titles(history({ logros: [title()], partidos: others, rondas: [base] }))[0].final).toBeNull()
  })

  it("la Liga es de equipos y no toma una cancha como la final; Interparque lleva el año y no tiene categoría", () => {
    const liga = { competencia: "liga" as const, modalidad: "dobles" as const, torneo: torneo("l", "Liga Invierno 2026", 2026), categoria: { id: "mb", nombre: "Mixto B" }, ...at("2026-09-19") }
    const interparque = { competencia: "interparque" as const, torneo: torneo("i", "4ta edición", 2026), categoria: null, fecha: { valor: "2026", precision: "anio" as const } }
    const found = titles(history({ logros: [title(interparque), title({ ...liga, porEquipo: true })], partidos: [match("1", liga)] }))
    expect(found.map(({ flag, category, final }) => [flag, category, final])).toEqual([
      ["Liga Invierno 2026", "Mixto B", null],
      ["Interparque, 4ta edición 2026", "", null],
    ])
  })
})

describe("compartir es solo para el jugador con su cuenta (J6)", () => {
  it("ninguna página, ruta ni componente usa todavía las imágenes", () => {
    const files = ["app", "components", "lib"].flatMap((dir) =>
      readdirSync(dir, { recursive: true, encoding: "utf-8" })
        .filter((file) => /\.tsx?$/.test(file) && !file.includes("__tests__"))
        .map((file) => `${dir}/${file.replaceAll("\\", "/")}`),
    )
    const using = files.filter((file) => /["'][^"']*\/(exportPlayerStory|shareStories)["']/.test(readFileSync(file, "utf-8")))
    expect(using).toEqual(["components/circuito/exportPlayerStory.ts"])
  })

  it("no nombran ningún dato personal (X1)", () => {
    for (const file of ["lib/players/profiles/shareStories.ts", "components/circuito/exportPlayerStory.ts"]) {
      expect(readFileSync(file, "utf-8"), file).not.toMatch(/player_private|createAdminClient|phone|email|\bmail\b|\bdni\b|birth|coin/i)
    }
  })
})
