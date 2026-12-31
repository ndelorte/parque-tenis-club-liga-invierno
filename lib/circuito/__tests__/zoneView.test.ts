import { beforeEach, describe, expect, it, vi } from "vitest"
import { displayWidthEm } from "../displayText"
import type { FeaturedMatchRow } from "../featuredMatches"
import { CIRCUITO_FORMAT_SPEC } from "../formatSpec"
import { generateBracket } from "../generateBracket"
import { computeSlotUpdates } from "../syncBracketSlots"
import { venueList, type Venue } from "../venues"
import type { ZoneTieChoice } from "../zoneTable"
import { buildZonePage, type ZoneBody } from "../zoneView"

type Row = FeaturedMatchRow
type Result = Partial<Pick<Row, "score" | "is_walkover" | "is_retirement" | "third_set_is_super_tiebreak">> & { winner: string }

const SEGUNDA = { name: "Caballeros Segunda", slug: "caballeros-segunda-single", type: "single" as const }
const DOBLE = { name: "Doble Damas Segunda", slug: "damas-segunda-dobles", type: "dobles" as const }

const VENUES = venueList([{ id: "ducilo", name: "Ducilo", address: "Calle 151 esquina 5", mapUrl: "https://mapa.test/ducilo" }])

const people = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    id: `p${i + 1}`,
    seed: i + 1,
    player_id: `j${i + 1}` as string | null,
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
  scheduled_date: null,
  scheduled_time: null,
  ...extra,
})

const drawn = (n: number): Row[] =>
  generateBracket(people(n).map(({ id, seed }) => ({ id, seed })), CIRCUITO_FORMAT_SPEC).rounds.flatMap((round, r) =>
    round.map((m, i) =>
      row(`r${r + 1}-${i}`, r + 1, i, m.participantA?.id ?? null, m.participantB?.id ?? null, { zone: m.group }),
    ),
  )

interface Rules {
  year?: number
  tieChoices?: ZoneTieChoice[]
}

// Lo que hace el panel después de cada resultado: completa semifinales y final.
function sync(n: number, rows: Row[], { year = 2027, tieChoices = [] }: Rules = {}): Row[] {
  const updates = computeSlotUpdates(
    generateBracket(people(n), CIRCUITO_FORMAT_SPEC).format,
    people(n).map(({ id, seed }) => ({ id, seed })),
    rows.map((m) => ({
      id: m.id,
      bracket: m.bracket,
      round: m.round_number,
      position: m.position,
      zone: m.zone,
      participantAId: m.participant_a_id,
      participantBId: m.participant_b_id,
      winnerId: m.winner_id,
      score: m.score,
      isWalkover: m.is_walkover,
      isRetirement: m.is_retirement,
      thirdSetIsSuperTiebreak: m.third_set_is_super_tiebreak,
    })),
    new Set(),
    { year, tieChoices },
  )
  return rows.map((m) => {
    const u = updates.find((x) => x.matchId === m.id)
    return u ? { ...m, participant_a_id: u.participantAId, participant_b_id: u.participantBId } : m
  })
}

// Juega una ronda. Sin resultado propio, gana el de menor número por 6-3 6-3.
function playRound(n: number, rows: Row[], round: number, results: Record<string, Result> = {}, rules?: Rules): Row[] {
  const number = (id: string) => Number(id.slice(1))
  return sync(
    n,
    rows.map((m) => {
      if (m.round_number !== round || !m.participant_a_id || !m.participant_b_id) return m
      const [a, b] = [m.participant_a_id, m.participant_b_id]
      const pair = [a, b].sort((x, y) => number(x) - number(y))
      const { winner, score, ...marks } = results[pair.join("-")] ?? { winner: pair[0] }
      return { ...m, ...marks, winner_id: winner, score: score ?? (winner === a ? "6-3 6-3" : "3-6 3-6") }
    }),
    rules,
  )
}

interface Options extends Rules {
  participants?: ReturnType<typeof people>
  category?: typeof SEGUNDA | typeof DOBLE
  shownNames?: Record<string, string>
  venues?: Venue[] | null
}
const page = (size: number, matches: Row[], { year = 2027, tieChoices = [], participants = people(size), category = SEGUNDA, shownNames = {}, venues = VENUES }: Options = {}) =>
  buildZonePage({ month: 12, year, status: "active" }, category, { drawSize: size, participants, shownNames, matches, tieChoices, venues })

function body(...args: Parameters<typeof page>): ZoneBody {
  const { main } = page(...args)
  if (main.kind !== "zones") throw new Error("sin sortear")
  return main
}
const names = (m: ZoneBody["final"]) => m!.sides.map((s) => s.name)
const order = (b: ZoneBody, zone = 0) => b.zones[zone].rows.map((r) => [r.position, r.id])

// p1, p2 y p3 se ganan entre ellos por el mismo marcador y le ganan a p4.
const TRIPLE_TIE = { "p1-p3": { winner: "p3" } }

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {})
})

describe("encabezado", () => {
  it.each([
    [4, "Todos contra todos y final, 4 inscriptos"],
    [5, "Todos contra todos, 5 inscriptos"],
    [6, "Dos zonas, semifinales y final, 6 inscriptos"],
    [7, "Dos zonas, semifinales y final, 7 inscriptos"],
  ])("%i inscriptos", (size, detail) => {
    expect(page(size, drawn(size))).toMatchObject({
      title: ["Single Caballeros", "Segunda"],
      round: "Zonas",
      detail: ["En juego, diciembre 2027.", detail],
    })
  })

  it("sin partidos: sin sortear y sin anunciar una ronda", () => {
    expect(page(6, [])).toMatchObject({ round: null, main: { kind: "not_drawn" } })
  })
})

describe("seis inscriptos: dos zonas, semifinales y final", () => {
  it("recién sorteado: tablas en cero y de dónde sale cada lugar", () => {
    const b = body(6, drawn(6))
    expect(b.zones.map((z) => [z.name, z.rows.length, z.leader, z.cut])).toEqual([
      ["Zona A", 3, "open", { after: 2, label: "Los dos primeros pasan a semifinales" }],
      ["Zona B", 3, "open", { after: 2, label: "Los dos primeros pasan a semifinales" }],
    ])
    expect(b.semifinals.map(names)).toEqual([
      ["1.º de la Zona A", "2.º de la Zona B"],
      ["1.º de la Zona B", "2.º de la Zona A"],
    ])
    expect(names(b.final)).toEqual(["Ganador de la semifinal 1", "Ganador de la semifinal 2"])
    expect(b.final!.story).toBe("Ganador de la semifinal 1 contra Ganador de la semifinal 2.")
    expect(b.champion).toEqual({ name: null })
    expect(b.groups.map((g) => [g.title, g.matches.length])).toEqual([["Zona A", 3], ["Zona B", 3]])
  })

  it("una zona terminada y la otra en juego: los dos que pasan ya ocupan su lugar", () => {
    const rows = playRound(6, drawn(6), 1).map((m) => (m.id === "r1-5" ? { ...m, winner_id: null, score: null } : m))
    const b = body(6, sync(6, rows))
    expect(b.zones.map((z) => z.leader)).toEqual(["closed", "open"])
    expect(b.semifinals.map(names)).toEqual([
      ["Jugador 1", "2.º de la Zona B"],
      ["1.º de la Zona B", "Jugador 4"],
    ])
  })

  it("terminado: semifinales cruzadas, campeón y partidos de zona aparte", () => {
    let rows = playRound(6, drawn(6), 1)
    rows = playRound(6, rows, 2)
    expect(page(6, rows).round).toBe("Final")
    expect(body(6, rows).final!.state).toBe("ready")
    rows = playRound(6, rows, 3)
    const b = body(6, rows)
    expect(page(6, rows).round).toBe("Finalizado")
    expect(b.semifinals.map((m) => m.state)).toEqual(["done", "done"])
    expect(b.champion).toEqual({ name: "Jugador 1" })
    expect(b.groups.flatMap((g) => g.matches)).toHaveLength(6)
  })

  it("siete inscriptos: zonas de cuatro y tres", () => {
    expect(body(7, drawn(7)).zones.map((z) => z.rows.length).sort()).toEqual([3, 4])
  })
})

describe("cuatro inscriptos: zona única y final", () => {
  it("recién sorteado: pasan los dos primeros y la final dice de qué puesto sale cada lugar", () => {
    const b = body(4, drawn(4))
    expect(b.zones[0]).toMatchObject({ leader: "open", cut: { after: 2, label: "Los dos primeros pasan a la final" } })
    expect(names(b.final)).toEqual(["1.º de la Zona única", "2.º de la Zona única"])
    expect(b.final!.story).toBe("1.º de la Zona única contra 2.º de la Zona única.")
  })

  it("zona terminada: juegan la final los dos que quedaron sobre la línea de corte", () => {
    const b = body(4, playRound(4, drawn(4), 1))
    expect(b.zones[0]).toMatchObject({ leader: "closed", cut: { after: 2, label: "Los dos primeros pasan a la final" } })
    expect(names(b.final)).toEqual(b.zones[0].rows.slice(0, b.zones[0].cut!.after).map((r) => r.name))
  })
})

describe("empate en el primer puesto", () => {
  it("«Empate, a definir» y no pasa nadie, ni en la página ni en el cuadro", () => {
    const rows = playRound(4, drawn(4), 1, TRIPLE_TIE)
    expect(rows.find((m) => m.round_number === 2)).toMatchObject({ participant_a_id: null, participant_b_id: null })
    const b = body(4, rows)
    expect(b.zones[0]).toMatchObject({ leader: null, cut: { after: 3, label: "Empate, a definir" } })
    expect(order(b).map(([position]) => position)).toEqual([1, 1, 1, 4])
    expect(names(b.final)).toEqual(["Empate en la Zona única, a definir", "Empate en la Zona única, a definir"])
    // El tamaño de letra sale del texto que se ve, no de "Por definir".
    expect(b.final!.sides[0].widthEm).toBe(displayWidthEm("Empate en la Zona única, a definir"))
    expect(b.final!.sides[0].longestWordEm).toBe(displayWidthEm("Empate"))
    expect(b.final!.state).toBe("waiting")
    expect(b.champion).toEqual({ name: null })
    expect(page(4, rows).round).toBe("Zonas")
  })

  it("con dos zonas, solo espera la empatada", () => {
    // Zona A: p1, p4 y p5.
    const b = body(6, playRound(6, drawn(6), 1, { "p1-p5": { winner: "p5" } }))
    expect(b.zones.map((z) => z.cut?.label)).toEqual(["Empate, a definir", "Los dos primeros pasan a semifinales"])
    expect(b.semifinals.map(names)).toEqual([
      ["Empate en la Zona A, a definir", "Jugador 3"],
      ["Jugador 2", "Empate en la Zona A, a definir"],
    ])
  })

  it("resuelto por el organizador: pasan los elegidos, y queda como cualquier zona terminada", () => {
    const tieChoices = [{ tiedIds: ["p1", "p2", "p3"], pickedIds: ["p3", "p1"] }]
    const rows = playRound(4, drawn(4), 1, TRIPLE_TIE, { tieChoices })
    const b = body(4, rows, { tieChoices })
    expect(order(b)).toEqual([[1, "p3"], [2, "p1"], [3, "p2"], [4, "p4"]])
    expect(b.zones[0]).toMatchObject({ leader: "closed", cut: { after: 2, label: "Los dos primeros pasan a la final" } })
    expect(names(b.final)).toEqual(["Jugador 3", "Jugador 1"])
    expect(page(4, rows, { tieChoices }).round).toBe("Final")
  })

  it("si después cambia un resultado y los empatados son otros, la elección vieja no vale", () => {
    const tieChoices = [{ tiedIds: ["p1", "p2", "p3"], pickedIds: ["p3", "p1"] }]
    const rows = playRound(4, drawn(4), 1, TRIPLE_TIE, { tieChoices })
    // p4 le gana a p3 y ahora empatan p1 y p2 solos: define el partido entre ellos.
    const changed = sync(4, rows.map((m) => {
      const ids = [m.participant_a_id, m.participant_b_id]
      return ids.includes("p3") && ids.includes("p4")
        ? { ...m, winner_id: "p4", score: m.participant_a_id === "p4" ? "6-3 6-3" : "3-6 3-6" }
        : m
    }), { tieChoices })
    const b = body(4, changed, { tieChoices })
    expect(names(b.final)).toEqual(["Jugador 1", "Jugador 2"])
    expect(changed.find((m) => m.round_number === 2)).toMatchObject({ participant_a_id: "p1", participant_b_id: "p2" })
  })

  it("con la final ya jugada, el empate se resolvió: se muestra la final y no se anuncia «a definir»", () => {
    // Cargada antes de esta regla, con el desempate de 2026.
    const rows = playRound(4, playRound(4, drawn(4), 1, TRIPLE_TIE, { year: 2026 }), 2, {}, { year: 2026 })
    const b = body(4, rows)
    expect(b.final!.state).toBe("done")
    expect(b.zones[0].cut).toBeNull()
    expect(b.champion!.name).not.toBeNull()
  })

  it("un torneo de 2026 conserva el desempate con el que se jugó", () => {
    const rows = playRound(4, drawn(4), 1, TRIPLE_TIE, { year: 2026 })
    const b = body(4, rows, { year: 2026 })
    expect(order(b)).toEqual([[1, "p1"], [2, "p2"], [3, "p3"], [4, "p4"]])
    expect(b.zones[0]).toMatchObject({ leader: "closed", cut: { after: 2, label: "Los dos primeros pasan a la final" } })
    expect(names(b.final)).toEqual(["Jugador 1", "Jugador 2"])
  })
})

describe("empate solo en el segundo puesto (OQ-61)", () => {
  // p1 gana todo; p2, p3 y p4 se ganan entre ellos por el mismo marcador.
  const TIE = { "p2-p4": { winner: "p4" } }

  it("«Empate, a definir»: pasa el primero y el otro lugar espera", () => {
    const rows = playRound(4, drawn(4), 1, TIE)
    expect(rows.find((m) => m.round_number === 2)).toMatchObject({ participant_a_id: "p1", participant_b_id: null })
    const b = body(4, rows)
    expect(b.zones[0]).toMatchObject({ leader: "closed", cut: { after: 4, label: "Empate, a definir" } })
    expect(order(b).map(([position]) => position)).toEqual([1, 2, 2, 2])
    expect(names(b.final)).toEqual(["Jugador 1", "Empate en la Zona única, a definir"])
    expect(page(4, rows).round).toBe("Zonas")
  })

  it("nunca lo decide el orden de los inscriptos", () => {
    const rows = playRound(4, drawn(4), 1, TIE)
    const b = body(4, rows, { participants: people(4).toReversed() })
    expect(names(b.final)).toEqual(["Jugador 1", "Empate en la Zona única, a definir"])
  })

  it("resuelto por el organizador, pasa el elegido", () => {
    const tieChoices = [{ tiedIds: ["p2", "p3", "p4"], pickedIds: ["p4"] }]
    const b = body(4, playRound(4, drawn(4), 1, TIE, { tieChoices }), { tieChoices })
    expect(names(b.final)).toEqual(["Jugador 1", "Jugador 4"])
    expect(b.zones[0].cut).toEqual({ after: 2, label: "Los dos primeros pasan a la final" })
  })

  it("en 2026 se define por la preclasificación, como siempre", () => {
    const rows = playRound(4, drawn(4), 1, TIE, { year: 2026 })
    const b = body(4, rows, { year: 2026 })
    expect(order(b)).toEqual([[1, "p1"], [2, "p2"], [3, "p3"], [4, "p4"]])
    expect(names(b.final)).toEqual(["Jugador 1", "Jugador 2"])
  })
})

describe("retiro que cambia al primero: la tabla y el cuadro salen del mismo cálculo", () => {
  // Resultados con el marcador visto desde el ganador, como los carga el panel.
  const play = (n: number, results: Record<string, Result>) => {
    const lose = (score: string) => score.split(" ").map((set) => set.split("-").reverse().join("-")).join(" ")
    const oriented = Object.entries(results).map(([pair, r]) => {
      const match = drawn(n).find((m) => pair.split("-").every((id) => [m.participant_a_id, m.participant_b_id].includes(id)))!
      return [pair, { ...r, score: match.participant_a_id === r.winner ? r.score : lose(r.score!) }]
    })
    return playRound(n, drawn(n), 1, Object.fromEntries(oriented))
  }

  it("con dos zonas, juegan las semifinales los que dice la tabla", () => {
    // Zona A: p1, p4 y p5.
    const rows = play(6, {
      "p1-p4": { winner: "p1", score: "6-4 6-4" },
      "p4-p5": { winner: "p4", score: "6-0 6-0" },
      "p1-p5": { winner: "p5", score: "6-0 5-0", is_retirement: true },
    })
    const b = body(6, rows)
    expect(order(b)).toEqual([[1, "p1"], [2, "p4"], [3, "p5"]])
    expect(b.semifinals.map(names)).toEqual([["Jugador 1", "Jugador 3"], ["Jugador 2", "Jugador 4"]])
    expect(rows.find((m) => m.round_number === 2 && m.position === 0)!.participant_a_id).toBe("p1")
    expect(rows.find((m) => m.round_number === 2 && m.position === 1)!.participant_b_id).toBe("p4")
  })

  it("con zona única, también la final", () => {
    const rows = play(4, {
      "p1-p2": { winner: "p1", score: "6-4 6-4" },
      "p2-p3": { winner: "p2", score: "6-0 6-0" },
      "p1-p3": { winner: "p3", score: "6-0 5-0", is_retirement: true },
    })
    const b = body(4, rows)
    expect(order(b).slice(0, 2)).toEqual([[1, "p1"], [2, "p2"]])
    expect(names(b.final)).toEqual(["Jugador 1", "Jugador 2"])
    expect(rows.find((m) => m.round_number === 2)).toMatchObject({ participant_a_id: "p1", participant_b_id: "p2" })
  })
})

describe("cinco inscriptos: sin final", () => {
  it("el campeón es el primero y nadie «pasa»", () => {
    const b = body(5, playRound(5, drawn(5), 1))
    expect(b).toMatchObject({ final: null, semifinals: [], champion: { name: "Jugador 1" } })
    expect(b.zones[0]).toMatchObject({ leader: "closed", cut: null })
  })

  it("en juego, campeón por definir; con empate, también", () => {
    expect(body(5, drawn(5)).champion).toEqual({ name: null })
    const tied = body(5, playRound(5, drawn(5), 1, TRIPLE_TIE))
    expect(tied.champion).toEqual({ name: null })
    expect(tied.zones[0].cut).toEqual({ after: 3, label: "Empate, a definir" })
  })
})

describe("partidos", () => {
  const played = (result: Result) => {
    const b = body(4, playRound(4, drawn(4), 1, { "p1-p2": result }))
    const match = b.groups[0].matches.find((m) => m.sides.every((s) => ["Jugador 1", "Jugador 2"].includes(s.name)))!
    return { match, row: (id: string) => b.zones[0].rows.find((r) => r.id === id)!, body: b }
  }

  it("W.O.: la marca va en el renglón del que perdió, sin marcador, y suma 6-0 6-0", () => {
    const { match, row } = played({ winner: "p1", is_walkover: true })
    expect(match.sides[match.ending!.side].name).toBe("Jugador 2")
    expect(match).toMatchObject({ ending: { label: "W.O." }, cells: [] })
    expect(row("p2")).toMatchObject({ played: 3, setsWon: 4, setsLost: 2 })
  })

  it("retiro: «Ret.» en el renglón del que se retiró y cuentan solo los sets completos", () => {
    const winnerIsA = drawn(4).some((m) => m.participant_a_id === "p1" && m.participant_b_id === "p2")
    const { match, row } = played({ winner: "p1", is_retirement: true, score: winnerIsA ? "6-4 2-1" : "4-6 1-2" })
    expect(match.sides[match.ending!.side].name).toBe("Jugador 2")
    expect(match.ending!.label).toBe("Ret.")
    expect(row("p1")).toMatchObject({ setsWon: 5, setsLost: 0 })
  })

  const inTripleTie = (change: Partial<Row>) =>
    sync(4, playRound(4, drawn(4), 1, TRIPLE_TIE).map((m) => {
      const ids = [m.participant_a_id, m.participant_b_id]
      return ids.includes("p1") && ids.includes("p2") ? { ...m, ...change } : m
    }))

  it("súper tie-break cortado por retiro: vale como un set 7-6 y define el orden (OQ-60)", () => {
    const p1IsA = drawn(4).some((m) => m.participant_a_id === "p1" && m.participant_b_id === "p2")
    const rows = inTripleTie({ score: p1IsA ? "6-4 4-6 5-3" : "4-6 6-4 3-5", is_retirement: true, third_set_is_super_tiebreak: true })
    const b = body(4, rows)
    expect(b.zones[0]).toMatchObject({ leader: "closed", cut: { label: "Los dos primeros pasan a la final" } })
    expect(order(b).slice(0, 2)).toEqual([[1, "p2"], [2, "p3"]])
    expect(names(b.final)).toEqual(["Jugador 2", "Jugador 3"])
  })

  it("marcador ilegible que decide el primer puesto: sin puesto, sin «empate» y nadie pasa", () => {
    const rows = inTripleTie({ score: "6-4" })
    const b = body(4, rows)
    expect(b.zones[0]).toMatchObject({ leader: null, cut: null })
    expect(b.zones[0].rows.map((r) => r.position)).toEqual([null, null, null, 4])
    expect(names(b.final)).toEqual(["Por definir", "Por definir"])
    expect(rows.find((m) => m.round_number === 2)).toMatchObject({ participant_a_id: null, participant_b_id: null })
  })

  it("dobles: apellidos en tablas y partidos, nombre completo en el campeón", () => {
    const participants = people(4).map((p, i) => ({ ...p, display_name: `Ceibo Ana ${i} / Tala Eva ${i}` }))
    const shownNames = Object.fromEntries(participants.map((p, i) => [p.id, `Ceibo ${i} / Tala ${i}`]))
    const rows = playRound(4, playRound(4, drawn(4), 1), 2)
    const b = body(4, rows, { participants, shownNames, category: DOBLE })
    expect(b.entrantLabel).toBe("Pareja")
    expect(b.zones[0].rows[0].name).toBe("Ceibo 0 / Tala 0")
    expect(b.champion).toEqual({ name: "Ceibo Ana 0 / Tala Eva 0" })
  })

  it("un inscripto «A confirmar» figura sin darse por conocido", () => {
    const participants = people(4)
    Object.assign(participants[3], { player_id: null, display_name: "A confirmar" })
    const b = body(4, drawn(4), { participants })
    expect(b.zones[0].rows.find((r) => r.id === "p4")).toMatchObject({ name: "A confirmar", known: false })
  })
})

describe("día, hora y sede", () => {
  const when = { scheduled_date: "2027-12-11", scheduled_time: "10:00:00", venue_id: "ducilo" }

  it("partidos de zona, semifinales y final, aunque no tengan rivales", () => {
    const rows = drawn(6).map((m, i) => (i % 2 === 0 || m.round_number > 1 ? { ...m, ...when } : m))
    const b = body(6, rows)
    for (const match of [...b.semifinals, b.final!]) expect(match.schedule).toMatchObject({ shortDay: "Sáb 11", venue: { name: "Ducilo" } })
    expect(b.semifinals[0].story).toBe("1.º de la Zona A contra 2.º de la Zona B. Sábado 11 de diciembre, 10:00, en Ducilo.")
    const zone = b.groups.flatMap((g) => g.matches)
    expect(zone.filter((m) => m.schedule).map((m) => m.id).sort()).toEqual(rows.filter((m) => m.round_number === 1 && m.scheduled_date).map((m) => m.id).sort())
  })

  it("la final que todavía no está cargada no toma el horario de otro partido", () => {
    const rows = drawn(4).filter((m) => m.round_number === 1).map((m) => ({ ...m, ...when }))
    expect(body(4, rows).final).toMatchObject({ id: "final", schedule: null })
  })

  it("jugado, va el resultado", () => {
    const rows = playRound(4, drawn(4).map((m) => ({ ...m, ...when })), 1)
    const b = body(4, rows)
    expect(b.groups[0].matches.every((m) => m.schedule === null)).toBe(true)
    expect(b.final!.schedule).not.toBeNull()
  })
})

describe("importados de Challonge", () => {
  // Sin zona y con la ronda sin significado.
  const flat = (rows: Row[]) => rows.map((m, i) => ({ ...m, round_number: (i % 4) + 1, position: i, zone: null }))

  it("cuatro: la final es la revancha, no un partido más de la zona", () => {
    const rows = flat(playRound(4, playRound(4, drawn(4), 1), 2))
    const b = body(4, rows, { year: 2026 })
    expect(names(b.final).sort()).toEqual(["Jugador 1", "Jugador 2"])
    expect(b.groups[0].matches).toHaveLength(6)
    expect(b.zones[0].rows.map((r) => r.played)).toEqual([3, 3, 3, 3])
    expect(b.champion).toEqual({ name: "Jugador 1" })
  })

  it("seis: se reconstruyen las zonas", () => {
    const rows = flat(playRound(6, playRound(6, playRound(6, drawn(6), 1), 2), 3))
    const b = body(6, rows, { year: 2026 })
    expect(b.zones.map((z) => z.rows.length)).toEqual([3, 3])
    expect(b.semifinals).toHaveLength(2)
    expect(b.champion).toEqual({ name: "Jugador 1" })
  })

  it("siete: no se reconstruye, y se ven todos los partidos sin tablas", () => {
    const rows = flat(playRound(7, playRound(7, playRound(7, drawn(7), 1), 2), 3))
    const b = body(7, rows, { year: 2026 })
    expect(b.zones).toEqual([])
    const shown = b.groups.flatMap((g) => g.matches).length + (b.final ? 1 : 0)
    expect(shown).toBe(rows.length)
  })

  it("a medio cargar: los partidos que hay, sin tomar ninguno por la final", () => {
    const b = body(4, [row("x", 2, 0, "p1", "p2", { winner_id: "p1", score: "6-1 6-1" })], { year: 2026 })
    expect(b).toMatchObject({ zones: [], semifinals: [], final: null, champion: null })
    expect(b.groups[0].matches).toHaveLength(1)
  })
})
