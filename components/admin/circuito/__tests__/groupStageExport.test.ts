import { describe, expect, it, vi } from "vitest"
import type { ZoneTieChoice } from "@/lib/circuito/zoneTable"
import { buildZonePage } from "@/lib/circuito/zoneView"
import { buildGroupStageExport as buildExport, isGroupFormat, type GroupStageMatchInput } from "../groupStageExport"

type Args = Parameters<typeof buildExport>
const buildGroupStageExport = (format: Args[0], matches: Args[1], people: Args[2], year = 2026, tieChoices: ZoneTieChoice[] = []) =>
  buildExport(format, matches, people, { year, tieChoices })

type Zone = "A" | "B" | null

let seq = 0
function match(
  round: number,
  position: number,
  a: string | null,
  b: string | null,
  opts: { zone?: Zone; score?: string; winner?: string } = {},
): GroupStageMatchInput {
  const played = !!opts.winner
  return {
    id: `m${++seq}`,
    round_number: round,
    position,
    zone: opts.zone ?? null,
    participant_a_id: a,
    participant_b_id: b,
    score: opts.score ?? null,
    winner_id: opts.winner ?? null,
    status: played ? "played" : "scheduled",
    is_walkover: false,
  }
}

function participants(n: number) {
  return Object.fromEntries(
    Array.from({ length: n }, (_, i) => [`p${i + 1}`, { name: `Jugador ${i + 1}`, seed: i + 1 }]),
  )
}

// Todos contra todos entre los ids; gana siempre el de menor número (p1 > p2 > ...).
function roundRobin(ids: string[], zone: Zone, playedCount = Infinity) {
  const out: GroupStageMatchInput[] = []
  let pos = 0
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const played = out.length < playedCount
      out.push(
        match(1, pos++, ids[i], ids[j], { zone, ...(played ? { score: "6-2 6-2", winner: ids[i] } : {}) }),
      )
    }
  }
  return out
}

describe("isGroupFormat", () => {
  it("reconoce los 3 formatos con grupos", () => {
    expect(isGroupFormat("round_robin_with_final")).toBe(true)
    expect(isGroupFormat("round_robin_pure")).toBe(true)
    expect(isGroupFormat("groups_then_knockout")).toBe(true)
  })
  it("no incluye eliminación simple ni importados", () => {
    expect(isGroupFormat("single_elimination")).toBe(false)
    expect(isGroupFormat(null)).toBe(false)
  })
})

describe("buildGroupStageExport — 4 inscriptos (round_robin_with_final)", () => {
  const ids = ["p1", "p2", "p3", "p4"]
  const final = match(2, 0, null, null)

  it("un solo grupo, 2 clasifican y final con cruces escritos", () => {
    const data = buildGroupStageExport("round_robin_with_final", [...roundRobin(ids, null), final], participants(4))
    expect(data.groups).toHaveLength(1)
    expect(data.groups[0].name).toBe("Grupo único")
    expect(data.groups[0].qualifies).toBe(2)
    expect(data.groups[0].total).toBe(6)
    expect(data.knockout).not.toBeNull()
    expect(data.placeholders[final.id]).toEqual(["1º del grupo", "2º del grupo"])
    expect(data.champion).toBeNull()
  })

  it("sin partidos jugados ordena por seed", () => {
    const data = buildGroupStageExport(
      "round_robin_with_final",
      [...roundRobin(["p3", "p1", "p4", "p2"], null, 0), final],
      participants(4),
    )
    expect(data.groups[0].played).toBe(0)
    expect(data.groups[0].rows.map((r) => r.id)).toEqual(["p1", "p2", "p3", "p4"])
  })

  it("ordena por victorias y cuenta jugados", () => {
    // p4 le gana a todos; el resto, p2 > p3 > p1 por tener el mismo score que el motor no define: solo chequeo el líder.
    const ms = [
      match(1, 0, "p1", "p4", { score: "2-6 2-6", winner: "p4" }),
      match(1, 1, "p2", "p4", { score: "2-6 2-6", winner: "p4" }),
      match(1, 2, "p3", "p4", { score: "2-6 2-6", winner: "p4" }),
      match(1, 3, "p1", "p2"),
      match(1, 4, "p1", "p3"),
      match(1, 5, "p2", "p3"),
    ]
    const data = buildGroupStageExport("round_robin_with_final", [...ms, final], participants(4))
    expect(data.groups[0].rows[0].id).toBe("p4")
    expect(data.groups[0].played).toBe(3)
    expect(data.groups[0].total).toBe(6)
  })
})

describe("buildGroupStageExport — 5 inscriptos (round_robin_pure)", () => {
  const ids = ["p1", "p2", "p3", "p4", "p5"]

  it("sin llave y sin campeón si falta algún partido", () => {
    const data = buildGroupStageExport("round_robin_pure", roundRobin(ids, null, 9), participants(5))
    expect(data.knockout).toBeNull()
    expect(data.placeholders).toEqual({})
    expect(data.groups[0].qualifies).toBe(1)
    expect(data.groups[0].played).toBe(9)
    expect(data.groups[0].total).toBe(10)
    expect(data.champion).toBeNull()
  })

  it("campeón = 1º del grupo cuando se jugaron los 10 partidos", () => {
    const data = buildGroupStageExport("round_robin_pure", roundRobin(ids, null), participants(5))
    expect(data.groups[0].played).toBe(10)
    expect(data.champion).toEqual({ id: "p1", name: "Jugador 1" })
    expect(data.groups[0].rows.map((r) => r.id)).toEqual(ids)
  })

  it("sin nada jugado ordena por seed", () => {
    const data = buildGroupStageExport("round_robin_pure", roundRobin(["p5", "p3", "p1", "p4", "p2"], null, 0), participants(5))
    expect(data.groups[0].rows.map((r) => r.id)).toEqual(ids)
    expect(data.champion).toBeNull()
  })
})

describe("buildGroupStageExport — 6-7 inscriptos (groups_then_knockout)", () => {
  const semi1 = match(2, 0, null, null)
  const semi2 = match(2, 1, null, null)
  const final = match(3, 0, null, null)
  const zoneA = roundRobin(["p1", "p3", "p5"], "A")
  const zoneB = roundRobin(["p2", "p4", "p6"], "B", 0)

  it("arma Grupo A y Grupo B, 2 clasifican por grupo", () => {
    const data = buildGroupStageExport("groups_then_knockout", [...zoneA, ...zoneB, semi1, semi2, final], participants(6))
    expect(data.groups.map((g) => g.name)).toEqual(["Grupo A", "Grupo B"])
    expect(data.groups.every((g) => g.qualifies === 2)).toBe(true)
    expect(data.groups.every((g) => g.total === 3)).toBe(true)
    expect(data.champion).toBeNull()
  })

  it("semis cruzadas y final con ganadores de semi", () => {
    const data = buildGroupStageExport("groups_then_knockout", [...zoneA, ...zoneB, semi1, semi2, final], participants(6))
    expect(data.knockout?.rounds).toHaveLength(2)
    expect(data.placeholders[semi1.id]).toEqual(["1º Grupo A", "2º Grupo B"])
    expect(data.placeholders[semi2.id]).toEqual(["1º Grupo B", "2º Grupo A"])
    expect(data.placeholders[final.id]).toEqual(["Ganador semi 1", "Ganador semi 2"])
  })

  it("cada grupo cuenta sus jugados y ordena por victorias o seed", () => {
    const data = buildGroupStageExport("groups_then_knockout", [...zoneA, ...zoneB, semi1, semi2, final], participants(6))
    const [a, b] = data.groups
    expect(a.played).toBe(3)
    expect(a.rows.map((r) => r.id)).toEqual(["p1", "p3", "p5"])
    expect(b.played).toBe(0)
    expect(b.rows.map((r) => r.id)).toEqual(["p2", "p4", "p6"]) // por seed
  })

  it("con 7 inscriptos un grupo tiene 4 jugadores y 6 partidos", () => {
    const four = roundRobin(["p1", "p3", "p5", "p7"], "A", 0)
    const data = buildGroupStageExport("groups_then_knockout", [...four, ...zoneB, semi1, semi2, final], participants(7))
    expect(data.groups[0].rows).toHaveLength(4)
    expect(data.groups[0].total).toBe(6)
    expect(data.groups[1].total).toBe(3)
  })
})

describe("buildGroupStageExport — empates", () => {
  // p1, p2 y p3 se ganan en ronda por el mismo marcador y le ganan al resto.
  const tied = (ids: string[], zone: Zone) =>
    roundRobin(ids, zone).map((m) =>
      m.participant_a_id === "p1" && m.participant_b_id === "p3" ? { ...m, winner_id: "p3", score: "2-6 2-6" } : m,
    )
  const final = match(2, 0, null, null)
  const FOUR = ["p1", "p2", "p3", "p4"]
  const choice = { tiedIds: ["p1", "p2", "p3"], pickedIds: ["p3", "p1"] }
  const positions = (g: { rows: { id: string; position: number | null; highlighted: boolean }[] }) =>
    g.rows.map((r) => [r.id, r.position, r.highlighted])

  it("2027: comparten el puesto, nadie se resalta y la llave dice «Empate, a definir»", () => {
    const data = buildGroupStageExport("round_robin_with_final", [...tied(FOUR, null), final], participants(4), 2027)
    expect(positions(data.groups[0])).toEqual([["p1", 1, false], ["p2", 1, false], ["p3", 1, false], ["p4", 4, false]])
    expect(data.groups[0].undefinedTie).toBe(true)
    expect(data.placeholders[final.id]).toEqual(["Empate, a definir", "Empate, a definir"])
  })

  it("2027: con la elección del organizador, en ese orden", () => {
    const data = buildGroupStageExport("round_robin_with_final", [...tied(FOUR, null), final], participants(4), 2027, [choice])
    expect(positions(data.groups[0])).toEqual([["p3", 1, true], ["p1", 2, true], ["p2", 3, false], ["p4", 4, false]])
    expect(data.groups[0].undefinedTie).toBe(false)
  })

  it("2027: con un marcador que no se puede contar, no numera a quienes dependen de él ni da clasificados", () => {
    const ms = tied(FOUR, null).map((m) => (m.participant_a_id === "p1" && m.participant_b_id === "p2" ? { ...m, score: "6-5 6-4" } : m))
    const log = vi.spyOn(console, "error").mockImplementation(() => {})
    const groupOf = (year: number) => buildGroupStageExport("round_robin_with_final", [...ms, final], participants(4), year).groups[0]
    const [in2027, in2026] = [groupOf(2027), groupOf(2026)]
    log.mockRestore()
    expect(in2027).toMatchObject({ undefinedScore: true, undefinedTie: false })
    expect(in2027.rows.map((r) => [r.position, r.highlighted])).toEqual([[null, false], [null, false], [null, false], [4, false]])
    expect(in2026).toMatchObject({ undefinedScore: false, undefinedTie: false })
  })

  it("2027, 5 inscriptos: sin campeón hasta que lo define el organizador", () => {
    const ms = tied([...FOUR, "p5"], null)
    expect(buildGroupStageExport("round_robin_pure", ms, participants(5), 2027).champion).toBeNull()
    expect(buildGroupStageExport("round_robin_pure", ms, participants(5), 2027, [choice]).champion).toEqual({ id: "p3", name: "Jugador 3" })
  })

  it("2027: un retiro con el súper tie-break cortado cuenta 7-6, como en la página", () => {
    const ms = tied(FOUR, null).map((m) =>
      m.participant_a_id === "p1" && m.participant_b_id === "p2"
        ? { ...m, score: "6-2 2-6 5-3", is_retirement: true, third_set_is_super_tiebreak: true }
        : m,
    )
    const data = buildGroupStageExport("round_robin_with_final", [...ms, final], participants(4), 2027)
    expect(data.groups[0].rows.map((r) => r.id).slice(0, 2)).toEqual(["p2", "p3"])
  })

  // La página recibe a los inscriptos por orden de carga; acá, el inverso de la preclasificación.
  const pageRows = (matches: GroupStageMatchInput[], n: number, tieChoices: ZoneTieChoice[]) => {
    const entrants = Object.entries(participants(n)).map(([id, { name, seed }]) => ({
      id, seed, player_id: id, player_2_id: null, display_name: name,
    })).toReversed()
    const { main } = buildZonePage(
      { month: 3, year: 2027, status: "active" },
      { name: "Caballeros Segunda", slug: "caballeros-segunda-single", type: "single" },
      {
        drawSize: n, participants: entrants, shownNames: {}, tieChoices, venues: null,
        matches: matches.map((x) => ({ ...x, bracket: "main", scheduled_date: null, scheduled_time: null })),
      },
    )
    if (main.kind !== "zones") throw new Error("sin sortear")
    return main.zones.map((z) => z.rows.map((r) => [r.position, r.id]))
  }

  // p1 le gana a todos; p2, p3 y p4 se ganan en ronda.
  const second = roundRobin(FOUR, null).map((m) =>
    m.participant_a_id === "p2" && m.participant_b_id === "p4" ? { ...m, winner_id: "p4", score: "2-6 2-6" } : m,
  )
  const FIVE = [...FOUR, "p5"]
  // p1 y p2 arriba; p3, p4 y p5 se ganan en ronda.
  const third = roundRobin(FIVE, null).map((m) =>
    m.participant_a_id === "p3" && m.participant_b_id === "p5" ? { ...m, winner_id: "p5", score: "2-6 2-6" } : m,
  )
  it.each<[string, "round_robin_with_final" | "round_robin_pure", GroupStageMatchInput[], number, ZoneTieChoice[]]>([
    ["sin jugar", "round_robin_with_final", [...roundRobin(FOUR, null, 0), final], 4, []],
    ["en juego", "round_robin_with_final", [...roundRobin(FOUR, null, 1), final], 4, []],
    ["triple empate sin definir", "round_robin_with_final", [...second, final], 4, []],
    ["triple empate con el segundo elegido", "round_robin_with_final", [...second, final], 4, [{ tiedIds: ["p2", "p3", "p4"], pickedIds: ["p3"] }]],
    ["triple empate del tercero al quinto", "round_robin_pure", third, 5, []],
  ])("2027: la imagen y la página dicen los mismos puestos, %s", (_, format, matches, n, choices) => {
    const { groups } = buildGroupStageExport(format, matches, participants(n), 2027, choices)
    expect(pageRows(matches, n, choices)).toEqual(groups.map((g) => g.rows.map((r) => [r.position, r.id])))
  })

  it("2026 no cambia: define la preclasificación y se resaltan los dos primeros", () => {
    const data = buildGroupStageExport("round_robin_with_final", [...tied(FOUR, null), final], participants(4))
    expect(positions(data.groups[0])).toEqual([["p1", 1, true], ["p2", 2, true], ["p3", 3, false], ["p4", 4, false]])
    expect(data.placeholders[final.id]).toEqual(["1º del grupo", "2º del grupo"])
    expect(buildGroupStageExport("round_robin_pure", tied([...FOUR, "p5"], null), participants(5)).champion).toMatchObject({ id: "p1" })
  })
})
