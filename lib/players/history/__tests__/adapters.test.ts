import { describe, expect, it } from "vitest"
import { calculateZoneStandings } from "@/lib/circuito/calculateZoneStandings"
import { adaptCircuito, circuitoRondas, type CircuitoMatchInput, type CircuitoRows } from "../adapters/circuito"
import { adaptInterparque, type InterparqueRows } from "../adapters/interparque"
import { adaptLiga, type LigaRows } from "../adapters/liga"
import { adaptMaster, type MasterRows } from "../adapters/master"
import { marcadorIncompleto } from "../adapters/shared"
import { ordenarPartidos } from "../order"
import { calcularPalmares } from "../stats"

// Todos los nombres son ficticios.
const players = [
  { id: "ana", display_name: "Prueba Ana" },
  { id: "bea", display_name: "Ejemplo Bea" },
  { id: "cora", display_name: "Ficticia Cora" },
  { id: "dina", display_name: "Muestra Dina" },
]

function m(id: string, round: number, a: string | null, b: string | null, winner: string | null, extra: Partial<CircuitoMatchInput> = {}): CircuitoMatchInput {
  return {
    id,
    category_id: "c1",
    bracket: "main",
    round_number: round,
    position: 0,
    zone: null,
    participant_a_id: a,
    participant_b_id: b,
    score: winner ? (winner === a ? "6-2 6-3" : "2-6 3-6") : null,
    winner_id: winner,
    status: winner ? "played" : "pending",
    is_walkover: false,
    ...extra,
  }
}

const participant = (id: string, player_id: string | null, display_name: string, player_2_id: string | null = null) => ({
  id,
  category_id: "c1",
  player_id,
  player_2_id,
  display_name,
  seed: null,
})

function circuito(matches: CircuitoMatchInput[], over: Partial<CircuitoRows> = {}, drawSize = 8, type = "single"): CircuitoRows {
  return {
    editions: [{ id: "e1", name: "Abierto de Prueba", month: 5, year: 2026 }],
    categories: [{ id: "c1", edition_id: "e1", name: "Categoría X", type, draw_size: drawSize }],
    participants: [
      participant("pa", "ana", "Prueba Ana"),
      participant("pb", "bea", "Ejemplo Bea"),
      participant("pc", "cora", "Ficticia Cora"),
      participant("pd", null, "Invitada Sin Ficha"),
      ...["pe", "pf", "pg", "ph"].map((id) => participant(id, null, `Relleno ${id}`)),
    ],
    matches,
    players,
    ...over,
  }
}

// Cuadro de 8 completo: pa gana la final contra pc.
const cuadro8: CircuitoMatchInput[] = [
  m("q1", 1, "pa", "pb", "pa", { position: 0 }),
  m("q2", 1, "pc", "pd", "pc", { position: 1 }),
  m("q3", 1, "pe", "pf", "pe", { position: 2 }),
  m("q4", 1, "pg", "ph", "pg", { position: 3 }),
  m("s1", 2, "pa", "pe", "pa", { position: 0 }),
  m("s2", 2, "pc", "pg", "pc", { position: 1 }),
  m("f", 3, "pa", "pc", "pa"),
]

describe("circuito: single", () => {
  it("normaliza partido, ronda, mes de la edición (R7) y título", () => {
    const h = adaptCircuito(circuito(cuadro8), "ana")
    expect(h.partidos.map((p) => p.instancia.etiqueta)).toEqual(["Cuartos de final", "Semifinales", "Final"])
    expect(h.partidos[0]).toMatchObject({
      id: "circuito:q1",
      competencia: "circuito",
      modalidad: "single",
      cuadro: "principal",
      fecha: { valor: "2026-05", precision: "mes" },
      ladoPropio: [{ playerId: "ana", nombre: "Prueba Ana" }],
      ladoRival: [{ playerId: "bea", nombre: "Ejemplo Bea" }],
      resultado: "ganado",
      marcador: "6-2 6-3",
      posicionEnMarcador: 1,
      esWO: false,
      marcadorIncompleto: false,
    })
    expect(h.logros.map((l) => l.tipo)).toEqual(["campeon"])
    expect(adaptCircuito(circuito(cuadro8), "cora").logros.map((l) => l.tipo)).toEqual(["finalista"])
  })

  it("H10: sin día cargado conserva mes y año; con día, usa ese día", () => {
    const viejos = adaptCircuito(circuito(cuadro8.map((x) => ({ ...x, scheduled_date: null }))), "ana")
    expect(viejos).toEqual(adaptCircuito(circuito(cuadro8), "ana"))
    expect(viejos.partidos.every((p) => p.fecha.valor === "2026-05" && p.fecha.precision === "mes" && !p.fecha.orden)).toBe(true)

    const conDia = cuadro8.map((x) => (x.id === "s1" ? { ...x, scheduled_date: "2026-05-16" } : x))
    const h = adaptCircuito(circuito(conDia), "ana")
    expect(h.partidos.map((p) => p.fecha)).toEqual([
      { valor: "2026-05", precision: "mes", orden: "2026-05-16" },
      { valor: "2026-05-16", precision: "dia" },
      { valor: "2026-05", precision: "mes", orden: "2026-05-16" },
    ])
    // La final sin día sigue antes que la semifinal; el título conserva el mes.
    expect(ordenarPartidos(h.partidos).map((p) => p.id)).toEqual(["circuito:f", "circuito:s1", "circuito:q1"])
    expect(h.logros[0].fecha).toEqual({ valor: "2026-05", precision: "mes" })
  })

  it("muestra el marcador desde el lado del ganador, como el sitio, y dice cuál número es del jugador", () => {
    const h = adaptCircuito(circuito([m("x", 1, "pb", "pa", "pa", { score: "2-6 3-6" })]), "bea")
    expect(h.partidos[0]).toMatchObject({ resultado: "perdido", marcador: "6-2 6-3", posicionEnMarcador: 2 })
    expect(h.partidos[0].secuencia).toEqual({ ronda: 1, posicion: 0 })
  })

  it("R5: un partido por WO no figura, pero la instancia se alcanzó", () => {
    const h = adaptCircuito(circuito([m("q1", 1, "pa", "pb", "pa", { is_walkover: true, status: "walkover" })]), "ana")
    expect(h.partidos).toEqual([])
    expect(h.rondas).toHaveLength(1)
  })

  it("R9: una final ganada por WO es título aunque no figure en el historial", () => {
    const matches = cuadro8.map((x) => (x.id === "f" ? { ...x, is_walkover: true, status: "walkover" } : x))
    const h = adaptCircuito(circuito(matches), "ana")
    expect(h.partidos.map((p) => p.id)).toEqual(["circuito:q1", "circuito:s1"])
    expect(calcularPalmares(h).titulos).toHaveLength(1)
  })

  it("partido sin ganador o sin rival no es un partido jugado", () => {
    const h = adaptCircuito(circuito([m("x", 1, "pa", "pb", null, { score: "6-4" }), m("bye", 1, "pa", null, null, { position: 1 })]), "ana")
    expect(h.partidos).toEqual([])
  })

  it("R6: antes de 2024 no entra", () => {
    const rows = circuito(cuadro8, { editions: [{ id: "e1", name: "Viejo", month: 5, year: 2023 }] })
    expect(adaptCircuito(rows, "ana")).toEqual({ partidos: [], logros: [], rondas: [] })
  })

  it("lado sin ficha vinculada: nombre mostrado y playerId nulo", () => {
    const h = adaptCircuito(circuito(cuadro8), "cora")
    expect(h.partidos[0].ladoRival).toEqual([{ playerId: null, nombre: "Invitada Sin Ficha" }])
  })

  it("un cuadro a medio cargar queda sin determinar", () => {
    const h = adaptCircuito(circuito([m("q1", 1, "pa", "pb", "pa")]), "ana")
    expect(h.partidos[0].instancia.tipo).toBe("sin_determinar")
    expect(h.logros).toEqual([])
  })
})

describe("circuito: 5 inscriptos con empate de tres en el primer puesto", () => {
  const ids = ["pa", "pb", "pc", "pd", "pe"]
  // pa, pb y pc se ganan en ronda y le ganan a pd y pe.
  const zona = ids.flatMap((a, i) =>
    ids.slice(i + 1).map((b) => m(`${a}-${b}`, 1, a, b, a === "pa" && b === "pc" ? "pc" : a, { score: a === "pa" && b === "pc" ? "4-6 4-6" : "6-4 6-4" })),
  )
  const rows = (year: number, over: Partial<CircuitoRows> = {}) => {
    const base = circuito(zona, over, 5)
    return { ...base, editions: [{ ...base.editions[0], year }], participants: base.participants.filter((p) => ids.includes(p.id)) }
  }
  const titulos = (r: CircuitoRows) => ["ana", "bea", "cora"].filter((id) => adaptCircuito(r, id).logros.some((l) => l.tipo === "campeon"))

  it("2027: sin campeón hasta que lo define el organizador", () => {
    expect(titulos(rows(2027))).toEqual([])
    expect(titulos(rows(2027, { tieChoices: () => [{ tiedIds: ["pa", "pb", "pc"], pickedIds: ["pc", "pa"] }] }))).toEqual(["cora"])
  })

  it("2026: el campeón de siempre", () => {
    expect(titulos(rows(2026))).toHaveLength(1)
  })
})

describe("circuito: dobles y repechaje", () => {
  const rows = () =>
    circuito(
      [...cuadro8, m("r1", 1, "pb", "pd", "pb", { bracket: "repechaje" })],
      {
        participants: [
          participant("pa", "ana", "Prueba Ana / Muestra Dina", "dina"),
          participant("pb", "bea", "Ejemplo Bea / Compañera Sin Ficha"),
          participant("pc", "cora", "Ficticia Cora / Otra Sin Ficha"),
          participant("pd", null, "Invitada Uno / Invitada Dos"),
          ...["pe", "pf", "pg", "ph"].map((id) => participant(id, null, `Relleno ${id}`)),
        ],
      },
      8,
      "dobles",
    )

  it("R2: el partido figura para cada persona de la pareja, con su compañero", () => {
    for (const id of ["ana", "dina"]) {
      const h = adaptCircuito(rows(), id)
      expect(h.partidos).toHaveLength(3)
      expect(h.partidos[0].modalidad).toBe("dobles")
      expect(h.partidos[0].ladoPropio.map((j) => j.playerId)).toEqual(["ana", "dina"])
      expect(h.partidos[0].ladoRival).toEqual([
        { playerId: "bea", nombre: "Ejemplo Bea" },
        { playerId: null, nombre: "Compañera Sin Ficha" },
      ])
      expect(h.logros.map((l) => l.tipo)).toEqual(["campeon"])
    }
  })

  it("R4: el repechaje cuenta, va etiquetado y da su propio campeón", () => {
    const h = adaptCircuito(rows(), "bea")
    expect(h.partidos.map((p) => p.cuadro)).toEqual(["principal", "repechaje"])
    expect(h.partidos[1]).toMatchObject({ resultado: "ganado", instancia: { tipo: "final" } })
    expect(h.logros.map((l) => l.tipo)).toEqual(["campeon_repechaje"])
  })
})

describe("circuito: categoría de 4 importada con la final mezclada en la primera ronda", () => {
  // Rondas guardadas 1,1,1,2,2,3,3: la final está en la ronda 1 y la ronda
  // máxima es de zona. pa y pb se cruzan dos veces.
  const zona = (finalGanador: string) => [
    m("z1", 1, "pc", "pd", "pc", { position: 0 }),
    m("final", 1, "pa", "pb", finalGanador, { position: 1 }),
    m("z2", 1, "pa", "pc", "pa", { position: 2 }),
    m("z3", 2, "pb", "pd", "pb", { position: 0 }),
    m("z4", 2, "pa", "pd", "pa", { position: 1 }),
    m("z5", 3, "pb", "pc", "pb", { position: 0 }),
    m("z6", 3, "pa", "pb", "pa", { position: 1 }),
  ]
  const parts = circuito([]).participants.slice(0, 4)

  it("no toma la ronda máxima como final; si ganó el mismo, el campeón se sabe", () => {
    const r = circuitoRondas(4, zona("pa"), parts)
    expect(r.campeonId).toBe("pa")
    expect(r.finalistaId).toBe("pb")
    expect(r.instancias.get("z5")!.tipo).toBe("zona")
    expect(r.instancias.get("final")!.tipo).toBe("sin_determinar")
    expect(r.instancias.get("z6")!.tipo).toBe("sin_determinar")
  })

  it("si los dos cruces tienen ganadores distintos, no adivina el campeón", () => {
    const r = circuitoRondas(4, zona("pb"), parts)
    expect(r.campeonId).toBeNull()
    expect(r.finalistaId).toBeNull()
  })

  it("con la numeración del motor, la ronda 2 es la final", () => {
    const motor = zona("pb").map((x) => ({ ...x, round_number: x.id === "final" ? 2 : 1 }))
    const r = circuitoRondas(4, motor, parts)
    expect(r.instancias.get("final")!.tipo).toBe("final")
    expect(r.campeonId).toBe("pb")
  })
})

function master(type: string, slug = "mid-master-2026"): MasterRows {
  const dobles = type === "double"
  const part = (id: string, player_id: string | null, name: string, player_2_id: string | null = null) => ({
    id,
    category_id: "c1",
    name,
    player_id,
    player_2_id,
  })
  const match = (id: string, phase: string, a: string, b: string, w: string | null, date: string | null, status = "played") => ({
    id,
    category_id: "c1",
    group_id: phase === "group" ? "g1" : null,
    phase,
    participant_1_id: a,
    participant_2_id: b,
    winner_participant_id: w,
    scheduled_date: date,
    score: w ? "6-4 6-4" : null,
    status,
  })
  return {
    editions: [{ id: "e1", slug, name: "Torneo Ficticio", year: 2026, status: "finished" }],
    categories: [{ id: "c1", edition_id: "e1", name: "Categoría Y", type }],
    groups: [{ id: "g1", name: "A" }],
    participants: [
      part("pa", "ana", dobles ? "Prueba Ana / Muestra Dina" : "Prueba Ana", dobles ? "dina" : null),
      part("pb", null, dobles ? "Sin Ficha Uno / Sin Ficha Dos" : "Sin Ficha"),
    ],
    matches: [
      match("g", "group", "pa", "pb", "pa", "2026-12-05"),
      match("wo", "group", "pa", "pb", "pa", "2026-12-06", "walkover"),
      match("sin", "semifinal", "pa", "pb", null, null, "pending"),
      match("f", "final", "pb", "pa", "pa", null),
    ],
    players,
  }
}

describe("mid / final master", () => {
  it("R5: excluye el WO marcado con is_walkover, y la final por WO sigue siendo título (D35)", () => {
    const rows = master("single", "final-master-2026")
    rows.matches = rows.matches.map((m) => (m.id === "g" || m.id === "f" ? { ...m, is_walkover: true } : m))
    const h = adaptMaster(rows, "ana")
    expect(h.partidos).toEqual([])
    expect(h.logros).toEqual([expect.objectContaining({ tipo: "campeon", competencia: "final-master" })])
  })

  it("single: zona y final, WO excluido (R5), sin ganador excluido, lado sin ficha", () => {
    const h = adaptMaster(master("single"), "ana")
    expect(h.partidos.map((p) => p.id)).toEqual(["mid-master:g", "mid-master:f"])
    expect(h.partidos[0]).toMatchObject({
      instancia: { etiqueta: "Zona A" },
      fecha: { valor: "2026-12-05", precision: "dia" },
      ladoRival: [{ playerId: null, nombre: "Sin Ficha" }],
    })
    expect(h.partidos[1].fecha).toEqual({ valor: "2026-12", precision: "mes", orden: "2026-12-06" })
    expect(h.logros.map((l) => l.tipo)).toEqual(["campeon"])
    expect(h.logros[0].fecha).toEqual(h.partidos[1].fecha)
    // La final está guardada como pb - pa: el jugador es el segundo número.
    expect(h.partidos.map((p) => p.posicionEnMarcador)).toEqual([1, 2])
  })

  it("R7: final y semifinal sin fecha toman el mes de la edición y van antes que las zonas", () => {
    const rows = master("single")
    const [zona, , semi, final] = rows.matches
    rows.matches = [
      { ...zona, id: "g1", scheduled_date: "2026-07-20" },
      { ...zona, id: "g2", scheduled_date: "2026-08-02" },
      { ...semi, winner_participant_id: "pa", score: "6-4 6-4", status: "played" },
      final,
    ]
    const h = adaptMaster(rows, "ana")
    expect(ordenarPartidos(h.partidos).map((p) => p.id)).toEqual(["f", "sin", "g2", "g1"].map((id) => `mid-master:${id}`))
    expect(h.partidos.find((p) => p.id === "mid-master:f")?.fecha).toMatchObject({ valor: "2026-08", precision: "mes" })

    // Categoría sin ningún partido fechado: se usan las demás de la edición.
    rows.categories.push({ id: "c2", edition_id: "e1", name: "Categoría Z", type: "single" })
    rows.matches = [{ ...final }, { ...zona, id: "otra", category_id: "c2", scheduled_date: "2026-08-02" }]
    expect(adaptMaster(rows, "ana").partidos[0].fecha).toMatchObject({ valor: "2026-08", precision: "mes" })

    // Sin ningún fechado en la edición queda solo el año.
    rows.matches = [final]
    expect(adaptMaster(rows, "ana").partidos[0].fecha).toEqual({ valor: "2026", precision: "anio" })
  })

  it("R1: dobles del Final Master, con compañero", () => {
    const h = adaptMaster(master("double", "final-master-2026"), "dina")
    expect(h.partidos[0]).toMatchObject({ competencia: "final-master", modalidad: "dobles" })
    expect(h.partidos[0].ladoPropio.map((j) => j.playerId)).toEqual(["ana", "dina"])
    expect(h.partidos[0].ladoRival.map((j) => j.nombre)).toEqual(["Sin Ficha Uno", "Sin Ficha Dos"])
  })

  it("el borrador y lo anterior a 2024 (R6) no entran", () => {
    for (const over of [{ status: "upcoming" }, { year: 2023 }]) {
      const rows = master("single")
      rows.editions = [{ ...rows.editions[0], ...over }]
      expect(adaptMaster(rows, "ana").partidos).toEqual([])
    }
  })
})

function liga(over: Partial<LigaRows> = {}): LigaRows {
  const serie = (id: string, round_id: string, extra: Partial<LigaRows["series"][number]> = {}) => ({
    id,
    round_id,
    category_id: "c1",
    home_team_id: "t1",
    away_team_id: "t2",
    scheduled_date: "2026-07-04",
    status: "completed",
    is_general_walkover: false,
    winner_team_id: "t1",
    ...extra,
  })
  const court = (id: string, series_id: string, extra: Partial<LigaRows["courtMatches"][number]> = {}) => ({
    id,
    series_id,
    court_number: 1,
    home_player_1_id: "ana",
    home_player_2_id: "bea",
    away_player_1_id: "cora",
    away_player_2_id: null,
    score: "6-3 6-4",
    winner_team_id: "t1",
    is_court_walkover: false,
    ...extra,
  })
  return {
    tournaments: [{ id: "to", name: "Liga de Prueba", season: 2026 }],
    categories: [{ id: "c1", tournament_id: "to", name: "Categoría Z" }],
    rounds: [
      { id: "r1", phase: "regular", name: "Fecha 1", round_number: 1, scheduled_date: null },
      { id: "rf", phase: "final", name: "Final", round_number: 1, scheduled_date: "2026-08-20" },
    ],
    series: [serie("s1", "r1"), serie("sf", "rf", { scheduled_date: null, status: "walkover", is_general_walkover: true })],
    courtMatches: [court("m1", "s1"), court("wo", "s1", { is_court_walkover: true }), court("m2", "s1", { winner_team_id: null }), court("f1", "sf")],
    teamPlayers: [
      { team_id: "t1", player_id: "ana", active: true },
      { team_id: "t2", player_id: "cora", active: true },
    ],
    players,
    ...over,
  }
}

describe("liga", () => {
  it("cada cancha es un partido de dobles; WO y sin ganador quedan fuera (R5)", () => {
    const h = adaptLiga(liga(), "cora")
    expect(h.partidos.map((p) => p.id)).toEqual(["liga:m1"])
    expect(h.partidos[0]).toMatchObject({
      modalidad: "dobles",
      resultado: "perdido",
      marcador: "6-3 6-4",
      posicionEnMarcador: 2,
      secuencia: { ronda: 1, posicion: 1 },
      instancia: { etiqueta: "Fecha 1" },
      fecha: { valor: "2026-07-04", precision: "dia" },
      ladoPropio: [{ playerId: "cora", nombre: "Ficticia Cora" }],
    })
  })

  it("el marcador va local - visitante, como el sitio, aunque gane el visitante", () => {
    const rows = liga()
    rows.courtMatches = [{ ...rows.courtMatches[0], score: "3-6 4-6", winner_team_id: "t2" }]
    expect(adaptLiga(rows, "cora").partidos[0]).toMatchObject({ resultado: "ganado", marcador: "3-6 4-6", posicionEnMarcador: 2 })
    expect(adaptLiga(rows, "ana").partidos[0]).toMatchObject({ resultado: "perdido", marcador: "3-6 4-6", posicionEnMarcador: 1 })
  })

  it("R9 / A3: la final por WO da título y final de equipo", () => {
    expect(adaptLiga(liga(), "ana").logros).toMatchObject([{ tipo: "campeon", porEquipo: true }])
    expect(adaptLiga(liga(), "cora").logros).toMatchObject([{ tipo: "finalista", porEquipo: true }])
    expect(adaptLiga(liga(), "bea").logros).toEqual([]) // no está en el plantel
  })

  it("sin ganador en la final no hay título", () => {
    const rows = liga()
    rows.series[1].winner_team_id = null
    expect(adaptLiga(rows, "ana").logros).toEqual([])
  })

  it("R6: temporada anterior a 2024 sin fecha no entra", () => {
    const rows = liga({ tournaments: [{ id: "to", name: "Vieja", season: 2023 }] })
    rows.series = rows.series.map((s) => ({ ...s, scheduled_date: null }))
    rows.rounds = rows.rounds.map((r) => ({ ...r, scheduled_date: null }))
    expect(adaptLiga(rows, "ana")).toEqual({ partidos: [], logros: [], rondas: [] })
  })
})

function interparque(start = "2026-09-06"): InterparqueRows {
  const p = (id: string, player_id: string | null, first_name: string, is_champion = false) => ({
    id,
    edition_id: "e1",
    first_name,
    last_name: "Ficticia",
    is_champion,
    player_id,
  })
  const match = (id: string, winner: string | null, status = "completed", score = "3-6 6-4 8-10") => ({
    id,
    edition_id: "e1",
    player_a_id: "ia",
    player_b_id: "ib",
    match_date: "2026-09-13",
    score: winner ? score : null,
    status,
    winner_player_id: winner,
  })
  return {
    editions: [{ id: "e1", number: 1, start_date: start }],
    players: [p("ia", null, "Invitada"), p("ib", "ana", "Ana", true)],
    matches: [match("m1", "ib"), match("sin", null, "scheduled")],
  }
}

describe("circuito: respuestas de Nico (J2)", () => {
  it("un partido con retiro cuenta igual y queda marcado", () => {
    const conRetiro = cuadro8.map((x) => (x.id === "q1" ? { ...x, score: "6-2 3-0", is_retirement: true } : x))
    const h = adaptCircuito(circuito(conRetiro), "ana")
    expect(h.partidos).toHaveLength(3)
    expect(h.partidos.filter((p) => p.conRetiro).map((p) => p.id)).toEqual(["circuito:q1"])
  })

  // Todos contra todos de 5: gana siempre el que está antes en la lista.
  const cinco = ["pa", "pb", "pc", "pd", "pe"]
  const liguilla = cinco.flatMap((a, i) => cinco.slice(i + 1).map((b) => m(`${a}-${b}`, 1, a, b, a)))

  it("con 5 inscriptos el segundo es subcampeón y figura entre las finales", () => {
    const logros = (jugador: string, matches = liguilla) => adaptCircuito(circuito(matches, {}, 5), jugador).logros.map((l) => l.tipo)
    expect(logros("ana")).toEqual(["campeon"])
    expect(logros("bea")).toEqual(["subcampeon"])
    expect(logros("cora")).toEqual([])
    expect(calcularPalmares(adaptCircuito(circuito(liguilla, {}, 5), "bea")).finales).toHaveLength(1)
    // Falta un partido: todavía no hay campeón ni segundo.
    expect(logros("bea", liguilla.map((x) => (x.id === "pd-pe" ? { ...x, winner_id: null, score: null, status: "pending" } : x)))).toEqual([])
  })

  // Hasta 2026 la página, el Ranking y el campeón usan calculateZoneStandings: el segundo también.
  // "X>Y" es X le ganó a Y; los que no se nombran son los de `liguilla`.
  const conResultados = (ganadores: string[], extra: Record<string, Partial<CircuitoMatchInput>> = {}) =>
    liguilla.map((x) => {
      const [a, b] = [x.participant_a_id!, x.participant_b_id!]
      const winner = ganadores.includes(`${b}>${a}`) ? b : a
      return { ...m(x.id, 1, a, b, winner), ...extra[x.id] }
    })
  it.each([
    ["triple empate en los tres primeros", conResultados(["pc>pa"]), { pc: 1, pa: 2, pb: 3 }, "pc", "pa"],
    ["triple empate del segundo al cuarto", conResultados(["pd>pb"]), { pd: 1, pb: 2, pc: 3 }, "pa", "pd"],
    [
      "marcador ilegible entre dos con los mismos ganados",
      conResultados(["pc>pb", "pe>pc"], { "pc-pd": { score: "abandono" } }),
      {},
      "pa",
      "pb",
    ],
    [
      "retiro que da vuelta la tabla de 2027",
      conResultados(["pd>pa"], { "pa-pe": { score: "6-0 3-0", is_retirement: true } }),
      {},
      "pa",
      "pb",
    ],
  ] as [string, CircuitoMatchInput[], Record<string, number>, string, string][])("en 2026, %s", (_, matches, seeds, campeon, segundo) => {
    const participants = cinco.map((id) => ({ ...participant(id, `ficha-${id}`, id), seed: seeds[id] ?? null }))
    const tabla = calculateZoneStandings(
      participants,
      matches.map((x) => ({ participantAId: x.participant_a_id!, participantBId: x.participant_b_id!, winnerId: x.winner_id!, score: x.score! })),
    ).map((p) => p.id)
    expect(tabla.slice(0, 2)).toEqual([campeon, segundo])
    for (const id of cinco) {
      const logros = adaptCircuito(circuito(matches, { participants }, 5), `ficha-${id}`).logros.map((l) => l.tipo)
      expect(logros, id).toEqual(id === campeon ? ["campeon"] : id === segundo ? ["subcampeon"] : [])
    }
  })
})

describe("interparque", () => {
  it("R1: single, sin categoría, con campeón del panel", () => {
    const h = adaptInterparque(interparque(), "ana")
    expect(h.partidos).toHaveLength(1)
    expect(h.partidos[0]).toMatchObject({
      competencia: "interparque",
      modalidad: "single",
      categoria: null,
      resultado: "ganado",
      marcador: "6-3 4-6 10-8",
      ladoRival: [{ playerId: null, nombre: "Invitada Ficticia" }],
      marcadorIncompleto: false,
    })
    expect(h.logros.map((l) => l.tipo)).toEqual(["campeon"])
  })

  it("R5: el partido marcado como W.O. en el panel no figura; sin la migración 039, sí", () => {
    const rows = interparque()
    const marcado = { ...rows, matches: rows.matches.map((x) => ({ ...x, is_walkover: x.id === "m1" })) }
    expect(adaptInterparque(marcado, "ana").partidos).toEqual([])
    expect(adaptInterparque(rows, "ana").partidos).toHaveLength(1)
  })

  it("R6: antes de 2024 no entra", () => {
    expect(adaptInterparque(interparque("2023-09-03"), "ana").partidos).toEqual([])
  })
})

describe("A2: marcador incompleto", () => {
  it.each(["3-6 0-3", "2-5", "6-4 3-6", "0-0", "O-6 0-6"])("%s", (s) => expect(marcadorIncompleto(s)).toBe(true))
  it.each(["6-0 6-0", "7-6(5) 7-5", "6-4 3-6 7-6", "6-4 3-6 10-8", "3-6 6-4 1-0"])("%s completo", (s) =>
    expect(marcadorIncompleto(s)).toBe(false),
  )
})
