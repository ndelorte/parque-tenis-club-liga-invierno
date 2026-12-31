import { describe, expect, it } from "vitest"
import type { CategoryMatchRow } from "../categoryRound"
import { displayWidthEm } from "../displayText"
import { buildDrawPage, categoryOptions, type DrawBody, type DrawMatch, type DrawParticipantInput } from "../drawView"
import { CIRCUITO_FORMAT_SPEC } from "../formatSpec"
import { generateBracket } from "../generateBracket"
import type { BracketSlotMatch } from "../syncBracketSlots"
import { venueList, type Venue } from "../venues"
import { emptyRepechaje, participants as inscriptos, play, sync, toRows } from "./bracketTestUtils"

type Row = CategoryMatchRow
type Tree = Extract<DrawBody, { kind: "tree" }>

const EDITION = { month: 12, year: 2027, status: "active" as const }
const TERCERA = { name: "Caballeros Tercera", slug: "caballeros-tercera-single", type: "single" as const }

const VENUES = venueList([{ id: "ducilo", name: "Ducilo", address: "Calle 151 esquina 5", mapUrl: "https://mapa.test/ducilo" }])

const people = (n: number): DrawParticipantInput[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `p${i + 1}`,
    seed: i + 1,
    player_id: `j${i + 1}`,
    player_2_id: null,
    display_name: `Jugador ${i + 1}`,
  }))

const row = (id: string, round: number, position: number, a: string | null, b: string | null, extra: Partial<Row> = {}): Row => ({
  id,
  bracket: "main",
  round_number: round,
  position,
  zone: null,
  participant_a_id: a,
  participant_b_id: b,
  winner_id: null,
  score: null,
  is_walkover: false,
  ...extra,
})

const drawn = (n: number): Row[] =>
  generateBracket(people(n).map(({ id, seed }) => ({ id, seed })), CIRCUITO_FORMAT_SPEC).rounds.flatMap((round, r) =>
    round.map((m, i) => row(`r${r + 1}-${i}`, r + 1, i, m.participantA?.id ?? null, m.participantB?.id ?? null)),
  )

function page(matches: Row[], { size = 8, participants = people(size), category = TERCERA as typeof TERCERA | { name: string; slug: string; type: "dobles" }, shownNames = {}, venues = VENUES as Venue[] | null } = {}) {
  return buildDrawPage(EDITION, category, { drawSize: size, participants, shownNames, matches, venues })
}
function tree(body: DrawBody): Tree {
  if (body.kind !== "tree") throw new Error(`no es un árbol: ${body.kind}`)
  return body
}
const matchesOf = (body: DrawBody, round: number): DrawMatch[] => tree(body).rounds[round].pairs.flatMap((p) => p.matches)

// Primer partido de un cuadro de 8 (p1 contra p8) con el resultado indicado.
const firstMatch = (extra: Partial<Row>) => {
  const rows = drawn(8)
  Object.assign(rows[0], extra)
  return matchesOf(page(rows).main, 0)[0]
}

describe("encabezado", () => {
  it("categoría, ronda, torneo y tamaño", () => {
    expect(page(drawn(8))).toMatchObject({
      title: ["Single Caballeros", "Tercera"],
      round: "Cuartos de final",
      detail: ["En juego, diciembre 2027.", "Cuadro de 8, 8 inscriptos"],
    })
    expect(page(drawn(12), { size: 12, category: { name: "Doble Mixto Segunda", slug: "x", type: "dobles" } })).toMatchObject({
      title: ["Doble Mixto", "Segunda"],
      detail: ["En juego, diciembre 2027.", "Cuadro de 16, 12 parejas"],
    })
  })

  it("con un finalista y una semifinal pendiente sigue en semifinales, y esa es la ronda que se abre", () => {
    const rows = drawn(8)
    rows.filter((m) => m.round_number === 1).forEach((m) => (m.winner_id = m.participant_a_id))
    Object.assign(rows[4], { participant_a_id: rows[0].winner_id, participant_b_id: rows[1].winner_id, winner_id: rows[0].winner_id })
    Object.assign(rows[5], { participant_a_id: rows[2].winner_id, participant_b_id: rows[3].winner_id })
    rows[6].participant_a_id = rows[0].winner_id
    const result = page(rows)
    expect(result.round).toBe("Semifinales")
    expect(tree(result.main).current).toBe(1)
    expect(matchesOf(result.main, 1).map((m) => [m.state, m.fed])).toEqual([["done", true], ["ready", true]])
    expect(matchesOf(result.main, 2)[0]).toMatchObject({ state: "waiting", fed: false, story: "Final. Jugador 1, preclasificado 1 contra Por definir." })
  })
})

describe("tamaños", () => {
  it.each([
    [8, ["Cuartos", "Semis", "Final"]],
    [16, ["Octavos", "Cuartos", "Semis", "Final"]],
    [32, ["16avos", "8vos", "4tos", "Semis", "Final"]],
  ])("cuadro de %i: pestañas", (size, tabs) => {
    const body = tree(page(drawn(size), { size }).main)
    expect(body.size).toBe(size)
    expect(body.rounds.map((r) => r.tab)).toEqual(tabs)
    expect(body.rounds[0].pairs).toHaveLength(size / 4)
    expect(body.rounds.at(-1)!.pairs).toEqual([expect.objectContaining({ next: null })])
  })

  it("más de 32: mensaje con el tamaño, sin anunciar ronda", () => {
    expect(page(drawn(40), { size: 40 })).toMatchObject({ round: null, main: { kind: "too_big", size: 64 } })
  })

  it("más de 32 lugares sin árbol: tampoco queda vacía", () => {
    expect(page([row("x", 1, 3, "p1", "p2"), row("y", 1, 5, "p3", "p4"), row("z", 1, 9, "p5", "p6")], { size: 33 }).main).toEqual({ kind: "too_big", size: 64 })
  })

  it("sin partidos: sin sortear", () => {
    expect(page([])).toMatchObject({ round: null, main: { kind: "not_drawn" }, repechaje: null })
  })
})

describe("partido", () => {
  it("pase libre: solo en la primera ronda", () => {
    const body = page(drawn(12), { size: 12 }).main
    expect(matchesOf(body, 0)[0]).toMatchObject({ state: "bye", cells: [], story: "Jugador 1, preclasificado 1, pase libre." })
    expect(matchesOf(body, 1)[0].state).toBe("waiting")
  })

  it("preclasificación: solo los primeros 8", () => {
    const [match] = matchesOf(page(drawn(16), { size: 16 }).main, 0)
    expect(match.sides.map((s) => [s.name, s.seed])).toEqual([["Jugador 1", 1], ["Jugador 16", null]])
  })

  it("jugado: un casillero por set y quién ganó cada uno", () => {
    expect(firstMatch({ winner_id: "p8", score: "6-4 4-6 6-7(5)" })).toMatchObject({
      state: "done",
      sides: [{ result: "lost" }, { result: "won" }],
      cells: [{ games: ["6", "4"], wonBy: 0 }, { games: ["4", "6"], wonBy: 1 }, { games: ["6", "7"], wonBy: 1 }],
      ending: null,
      story: "Jugador 8, preclasificado 8 le ganó a Jugador 1, preclasificado 1, 4-6 6-4 7-6.",
    })
  })

  it.each(["6-3 3-6 10-8", "6-3 3-6 [10-8]"])("súper tie-break %s", (score) => {
    expect(firstMatch({ winner_id: "p1", score }).cells[2]).toEqual({ games: ["10", "8"], wonBy: 0 })
  })

  it("W.O.: la marca va del lado del que perdió, sin el 6-0 6-0 que no se jugó", () => {
    expect(firstMatch({ winner_id: "p8", score: "0-6 0-6", is_walkover: true })).toMatchObject({
      cells: [],
      ending: { side: 0, label: "W.O." },
      story: "Jugador 8, preclasificado 8 le ganó a Jugador 1, preclasificado 1, por walkover.",
    })
  })

  it("retiro: el set cortado no lo gana nadie", () => {
    const match = firstMatch({ winner_id: "p1", score: "4-6 5-3", is_retirement: true })
    expect(match.cells.map((c) => c.wonBy)).toEqual([1, null])
    expect(match.ending).toEqual({ side: 1, label: "Ret." })
    expect(match.story).toMatch(/4-6 5-3, por retiro\.$/)
  })

  it("retiro en el tercer set: un 7-6 de súper tie-break son puntos parciales", () => {
    expect(firstMatch({ winner_id: "p1", score: "6-4 4-6 7-6", is_retirement: true }).cells[2].wonBy).toBeNull()
  })

  it("sin la columna de retiro (migración 026) no hay marca", () => {
    expect(firstMatch({ winner_id: "p1", score: "6-4 6-4" }).ending).toBeNull()
  })

  it("un marcador que no se puede leer se muestra tal cual", () => {
    expect(firstMatch({ winner_id: "p1", score: "6-4 abandono" })).toMatchObject({ cells: [], rawScore: "6-4 abandono" })
  })

  it("contra un lugar «A confirmar» el partido todavía no está listo", () => {
    const participants = people(8)
    Object.assign(participants[7], { player_id: null, display_name: "A confirmar", seed: null })
    const [match] = matchesOf(page(drawn(8), { participants }).main, 0)
    expect(match).toMatchObject({ state: "waiting", sides: [{ known: true }, { name: "A confirmar", known: false }] })
  })
})

describe("día, hora y sede", () => {
  const when = { scheduled_date: "2027-12-11", scheduled_time: "10:00:00" }

  it("el que falta jugar los muestra y los dice; jugado, va el resultado", () => {
    expect(firstMatch({ ...when, venue_id: "ducilo" })).toMatchObject({
      state: "ready",
      schedule: { shortDay: "Sáb 11", time: "10:00", venue: { name: "Ducilo" } },
      story: "Por jugarse: Jugador 1, preclasificado 1 contra Jugador 8, preclasificado 8. Sábado 11 de diciembre, 10:00, en Ducilo.",
    })
    const played = firstMatch({ ...when, winner_id: "p1", score: "6-0 6-0" })
    expect(played.schedule).toBeNull()
    expect(played.story).not.toContain("Sábado")
  })

  it("el ancho del nombre cuenta el número de preclasificado: con él, el CSS sabe si entra al lado del horario", () => {
    const [seeded] = firstMatch(when).sides
    expect(seeded).toMatchObject({ seed: 1, widthEm: displayWidthEm("Jugador 1 (1)"), twoLinesEm: displayWidthEm("Jugador") })
    const [unseeded] = matchesOf(page([row("x", 1, 0, "p9", "p10"), ...drawn(16).slice(1)], { size: 16 }).main, 0)[0].sides
    expect(unseeded).toMatchObject({ seed: null, widthEm: displayWidthEm("Jugador 9") })
  })

  it("sin día no muestra nada, tampoco la sede elegida", () => {
    expect(firstMatch({}).schedule).toBeNull()
    expect(firstMatch({ venue_id: "ducilo" })).toMatchObject({ schedule: null, story: expect.not.stringContaining("Ducilo") })
  })

  it("una semifinal programada sin rivales también", () => {
    const rows = drawn(8)
    Object.assign(rows[4], when)
    expect(matchesOf(page(rows).main, 1)[0]).toMatchObject({
      state: "waiting",
      schedule: { shortDay: "Sáb 11" },
      story: "Semifinal 1. Por definir. Sábado 11 de diciembre, 10:00, en Parque Tenis.",
    })
  })

  it("un pase libre con día cargado no", () => {
    const rows = drawn(9)
    const bye = rows.find((m) => m.round_number === 1 && !m.participant_b_id)!
    Object.assign(bye, when)
    const shown = matchesOf(page(rows, { size: 9 }).main, 0).find((m) => m.id === bye.id)!
    expect(shown).toMatchObject({ state: "bye", schedule: null, story: expect.stringMatching(/pase libre\.$/) })
  })

  it("un pase libre del repechaje tampoco, y el partido siguiente sí", () => {
    const rep = (id: string, round: number, position: number, a: string | null, b: string | null) =>
      row(id, round, position, a, b, { bracket: "repechaje", ...when })
    const { repechaje } = page([...drawn(8), rep("x", 1, 0, "p5", "p8"), rep("y", 1, 1, null, "p6"), rep("z", 2, 0, null, "p6")])
    expect(matchesOf(repechaje!, 0).map((m) => [m.state, m.schedule?.shortDay])).toEqual([["ready", "Sáb 11"], ["bye", undefined]])
    expect(matchesOf(repechaje!, 1)[0].schedule?.shortDay).toBe("Sáb 11")
  })

  it("un cuadro importado que se ve por rondas también los muestra", () => {
    const { main } = page([row("x", 1, 3, "p1", "p2", when), row("y", 1, 5, "p3", "p4")])
    if (main.kind !== "list") throw new Error(main.kind)
    expect(main.sections.flatMap((s) => s.matches).map((m) => m.schedule?.time)).toEqual(["10:00", undefined])
  })

  it("si no se pudieron leer las sedes, día y hora sin sede", () => {
    const rows = drawn(8)
    Object.assign(rows[0], when, { venue_id: "ducilo" })
    const [match] = matchesOf(page(rows, { venues: null }).main, 0)
    expect(match.schedule).toMatchObject({ shortDay: "Sáb 11", time: "10:00", venue: null })
    expect(match.story).toMatch(/Sábado 11 de diciembre, 10:00\.$/)
  })
})

describe("campeón", () => {
  it("en dobles, apellidos en el cuadro y nombre completo en el campeón", () => {
    const rows = drawn(8)
    for (const m of rows) {
      if (m.round_number > 1) {
        const [a, b] = [0, 1].map((i) => rows.find((x) => x.round_number === m.round_number - 1 && x.position === 2 * m.position + i)!)
        Object.assign(m, { participant_a_id: a.winner_id, participant_b_id: b.winner_id })
      }
      m.winner_id = m.participant_a_id
    }
    const participants = people(8)
    participants[0].display_name = "Fede Rivas / Martin Salas"
    const result = page(rows, {
      participants,
      shownNames: { p1: "Rivas / Salas" },
      category: { name: "Caballeros Segunda", slug: "x", type: "dobles" },
    })
    const body = tree(result.main)
    expect(result.round).toBe("Finalizado")
    expect(body).toMatchObject({ champion: "Fede Rivas / Martin Salas", current: 2 })
    expect(matchesOf(body, 2)[0].sides[0].name).toBe("Rivas / Salas")
  })
})

describe("cuadros importados", () => {
  // Solo los partidos jugados, con la posición en el orden de la API.
  it("reconstruye el árbol y agrega los pases libres, que no tienen fila", () => {
    const won = (id: string, round: number, position: number, a: string, b: string) => row(id, round, position, a, b, { winner_id: a, score: "6-1 6-1" })
    const rows = [
      won("a", 1, 0, "p4", "p5"),
      ...["p1 p4", "p2 p7", "p3 p6", "p8 p9"].map((pair, i) => won(`q${i}`, 2, i, ...(pair.split(" ") as [string, string]))),
      won("s0", 3, 0, "p1", "p2"),
      won("s1", 3, 1, "p3", "p8"),
      won("f", 4, 0, "p1", "p3"),
    ]
    const body = tree(page(rows, { size: 9 }).main)
    expect(body.size).toBe(16)
    expect(matchesOf(body, 0).filter((m) => m.state === "bye")).toHaveLength(7)
    expect(body.champion).toBe("Jugador 1")
  })

  it("a medio jugar, sin árbol posible: los partidos por ronda, con la misma ronda que el encabezado", () => {
    const rows = [
      row("b", 1, 7, "p3", "p6", { winner_id: "p3", score: "6-0 6-0" }),
      row("a", 1, 3, "p1", "p8", { winner_id: "p1", score: "6-0 6-0" }),
      row("c", 1, 9, "p2", "p7", { winner_id: "p2", score: "6-0 6-0" }),
      row("d", 1, 11, "p4", "p5", { winner_id: "p5", score: "0-6 0-6" }),
    ]
    const result = page(rows)
    expect(result.round).toBe("Semifinales")
    expect(result.main).toMatchObject({
      kind: "list",
      sections: [{ title: "Cuartos de final", matches: [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }] }],
    })
  })
})

describe("repechaje", () => {
  const rep = (id: string, round: number, position: number, a: string | null, b: string | null, extra: Partial<Row> = {}) =>
    row(id, round, position, a, b, { bracket: "repechaje", ...extra })

  it("va aparte y abre en la ronda con un partido listo, aunque otro lugar espere rival", () => {
    const { repechaje } = page([
      ...drawn(8),
      rep("x", 1, 0, "p8", "p5", { winner_id: "p5", score: "4-6 4-6" }),
      rep("y", 1, 1, "p6", "p7"),
      rep("z", 2, 0, "p5", null),
    ])
    const body = tree(repechaje!)
    expect(body.current).toBe(0)
    expect(body.rounds.map((r) => r.title)).toEqual(["Semifinales", "Final"])
    expect(matchesOf(body, 1)[0].state).toBe("waiting")
  })

  it("terminado, abre en la final aunque haya quedado un lugar sin rival", () => {
    const { repechaje } = page([
      ...drawn(8),
      rep("x", 1, 0, "p8", null),
      rep("y", 1, 1, "p6", "p7", { winner_id: "p6", score: "6-4 6-4" }),
      rep("z", 2, 0, "p8", "p6", { winner_id: "p8", score: "6-4 6-4" }),
    ])
    const body = tree(repechaje!)
    expect(matchesOf(body, 0)[0].state).toBe("bye")
    expect(body).toMatchObject({ current: 1, champion: "Jugador 8" })
  })

  // 11 inscriptos: con los preclasificados 2 y 3 eliminados en su debut, 6 pierden
  // su primer partido y juegan un repechaje de 8 con dos pases libres. Uno de los
  // dos queda guardado en el lugar B.
  describe("de 8 lugares con 6 jugadores, armado por el motor", () => {
    const ps = inscriptos(11)
    const seedOf = (id: string) => ps.find((p) => p.id === id)!.seed!
    // Juega los partidos con los dos jugadores definidos: gana el mejor
    // preclasificado, salvo que esté en `upset`.
    const playRound = (matches: BracketSlotMatch[], bracket: "main" | "repechaje", round: number, upset: string[] = []) => {
      let played = matches
      for (const { id, participantAId: a, participantBId: b } of matches.filter((m) => m.bracket === bracket && m.round === round)) {
        if (a && b) played = play(played, id, upset.includes(a) || (!upset.includes(b) && seedOf(b) < seedOf(a)) ? b : a)
      }
      return sync("single_elimination", ps, played)
    }
    const drawnMain = toRows(generateBracket(ps, CIRCUITO_FORMAT_SPEC), "main")
    const main = playRound(playRound(drawnMain, "main", 1), "main", 2, ["p2", "p3"])
    const closed = sync("single_elimination", ps, [...main, ...emptyRepechaje(main)])
    const repechajeOf = (matches: BracketSlotMatch[]) =>
      page(
        matches.map((m) =>
          row(m.id, m.round, m.position, m.participantAId, m.participantBId, { bracket: m.bracket, winner_id: m.winnerId, score: m.score }),
        ),
        { size: 11 },
      ).repechaje!

    it("los dos que pasan sin rival dicen «pase libre», también el del lugar B", () => {
      const first = closed.filter((m) => m.bracket === "repechaje" && m.round === 1)
      expect(first).toHaveLength(4)
      expect(first.filter((m) => !m.participantAId && m.participantBId)).toHaveLength(1)

      const matches = matchesOf(repechajeOf(closed), 0)
      expect(matches.map((m) => m.state)).toEqual(["bye", "ready", "ready", "bye"])
      expect([matches[0].story, matches[3].story]).toEqual([
        "Jugador 2, preclasificado 2, pase libre.",
        "Jugador 3, preclasificado 3, pase libre.",
      ])
    })

    it("con la primera ronda jugada, los partidos siguientes quedan armados", () => {
      const body = repechajeOf(playRound(closed, "repechaje", 1))
      expect(matchesOf(body, 0).map((m) => m.state)).toEqual(["bye", "done", "done", "bye"])
      expect(matchesOf(body, 1).map((m) => [m.state, m.fed])).toEqual([["ready", true], ["ready", true]])
    })
  })

  it("quien está solo en el lugar B y todavía no pasó de ronda sigue esperando rival", () => {
    const { repechaje } = page([...drawn(8), rep("x", 1, 0, null, "p8"), rep("y", 1, 1, "p6", "p7"), rep("z", 2, 0, null, null)])
    expect(matchesOf(repechaje!, 0)[0]).toMatchObject({ state: "waiting", sides: [{ known: false }, { name: "Jugador 8" }] })
  })
})

describe("selector de categoría", () => {
  it("orden fijo por nivel, con las de zonas y sin las que no tienen página", () => {
    const options = categoryOptions(
      [
        { name: "Caballeros Segunda", slug: "caballeros-segunda-dobles", type: "dobles", draw_size: 6 },
        { name: "Damas Primera", slug: "damas-primera-single", type: "single", draw_size: null },
        { name: "Damas Segunda", slug: "damas-segunda-single", type: "single", draw_size: 3 },
        { ...TERCERA, draw_size: 8 },
        { name: "Caballeros Primera", slug: "caballeros-primera-single", type: "single", draw_size: 32 },
      ],
      2027,
    )
    expect(options.map((o) => o.name)).toEqual(["Single Caballeros Primera", "Single Caballeros Tercera", "Doble Caballeros Segunda"])
  })
})
