import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ZoneScoreNotices } from "@/components/admin/circuito/ZoneScoreNotices"
import { CIRCUITO_FORMAT_SPEC } from "../formatSpec"
import { generateBracket } from "../generateBracket"
import type { BracketSlotMatch } from "../syncBracketSlots"
import { decidedPlaces, toPlayedMatchRow, type ZoneTieChoice } from "../zoneTable"
import { categoryZones, checkTieChoice, lostResults, withTieChoice, zoneScoreProblems, zoneTies } from "../zoneTies"
import { get, participants, play, slots, sync, toRows } from "./bracketTestUtils"

const FORMAT = "groups_then_knockout" as const
const rules = (tieChoices: ZoneTieChoice[] = [], year = 2027) => ({ year, tieChoices })
const toZoneRows = (rows: BracketSlotMatch[]) =>
  rows.map((m) => ({ ...toPlayedMatchRow(m), bracket: m.bracket, round_number: m.round, zone: m.zone }))
const zonesOf = (rows: BracketSlotMatch[], r = rules()) => categoryZones(FORMAT, toZoneRows(rows), r)

const num = (id: string | null) => Number(id!.slice(1))

// Zonas de `n` jugadas por orden de nivel, salvo el empate en ronda de `tied`
// (los tres se ganan entre ellos por el mismo marcador).
function zonesPlayed(n: number, tied: string[]) {
  const ps = participants(n)
  let rows = toRows(generateBracket(ps, CIRCUITO_FORMAT_SPEC), "main")
  for (const m of rows.filter((x) => x.round === 1)) {
    const [low, high] = [m.participantAId!, m.participantBId!].sort((a, b) => num(a) - num(b))
    rows = play(rows, m.id, low === tied[0] && high === tied[2] ? high : low)
  }
  return { ps, rows }
}
const zoneAOf = (n: number) =>
  [...new Set(toRows(generateBracket(participants(n), CIRCUITO_FORMAT_SPEC), "main")
    .filter((m) => m.zone === "A").flatMap((m) => [m.participantAId!, m.participantBId!]))].sort((a, b) => num(a) - num(b))

describe.each([6, 7])("%i inscriptos con empate de tres en la zona A", (n) => {
  const zoneA = zoneAOf(n)
  // Con 7, la zona de cuatro (sea cuál sea) empata en el segundo puesto.
  const tied = zoneA.length === 4 ? zoneA.slice(1) : zoneA.slice(0, 3)
  const places = zoneA.length === 4 ? [2] : [1, 2]
  const { ps, rows } = zonesPlayed(n, tied)

  it("quedan vacíos solo los lugares que salen de ese empate; la otra zona pasa", () => {
    const m = sync(FORMAT, ps, rows, rules())
    const zoneB = zonesOf(rows)[1].table
    const [firstB, secondB] = decidedPlaces(zoneB)
    expect(firstB && secondB).toBeTruthy()
    const firstA = places.includes(1) ? null : zoneA[0]
    expect(slots(get(m, "main-2-0"))).toEqual([firstA, secondB])
    expect(slots(get(m, "main-2-1"))).toEqual([firstB, null])
    expect(slots(get(m, "main-3-0"))).toEqual([null, null])
  })

  it("la elección completa las semifinales", () => {
    const pickedIds = [tied[2], tied[0]].slice(0, places.length)
    const choice = { tiedIds: tied.toReversed(), pickedIds }
    const m = sync(FORMAT, ps, rows, rules([choice]))
    expect(get(m, "main-2-1").participantBId).toBe(places.length === 2 ? tied[0] : tied[2])
    expect(get(m, "main-2-0").participantAId).toBe(places.length === 2 ? tied[2] : zoneA[0])
  })

  it("el panel pregunta por esa zona y esos puestos", () => {
    const ties = zoneTies(zonesOf(rows))
    expect(ties).toEqual([{ zone: "A", tie: { ids: expect.arrayContaining(tied), places, pickedIds: null } }])
    const pickedIds = tied.slice(0, places.length)
    expect(checkTieChoice(ties, { tiedIds: tied, pickedIds })).toEqual({ zone: "A" })
    expect(checkTieChoice(ties, { tiedIds: tied.slice(1), pickedIds })).toHaveProperty("error")
    expect(checkTieChoice(ties, { tiedIds: tied, pickedIds: ["p99"] })).toHaveProperty("error")
  })
})

describe("marcador que no se puede contar", () => {
  afterEach(() => vi.restoreAllMocks())

  // 4 inscriptos: tres con dos ganados y un "6-5 6-4" que el panel acepta.
  const four = (score: string) => {
    const ps = participants(4)
    let rows = toRows(generateBracket(ps, CIRCUITO_FORMAT_SPEC), "main")
    for (const m of rows.filter((x) => x.round === 1)) {
      const [low, high] = [m.participantAId!, m.participantBId!].sort((a, b) => num(a) - num(b))
      rows = play(rows, m.id, low === "p1" && high === "p3" ? high : low)
    }
    const bad = rows.find((m) => m.participantAId && [m.participantAId, m.participantBId].sort().join() === "p1,p2")!
    const oriented = bad.winnerId === bad.participantAId ? score : score.split(" ").map((s) => s.split("-").reverse().join("-")).join(" ")
    return { ps, bad, oriented, rows: rows.map((m) => (m.id === bad.id ? { ...m, score: oriented } : m)) }
  }
  const problemsOf = (rows: BracketSlotMatch[]) => {
    const zones = categoryZones("round_robin_with_final", toZoneRows(rows), rules())
    return { problems: zoneScoreProblems(zones), ties: zoneTies(zones) }
  }

  it("no se llena la final ni se pregunta un empate: el panel dice qué partido corregir", () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    const { ps, bad, oriented, rows } = four("6-5 6-4")
    expect(slots(get(sync("round_robin_with_final", ps, rows, rules()), "main-2-0"))).toEqual([null, null])
    const { problems, ties } = problemsOf(rows)
    expect(ties).toEqual([])
    expect(problems).toEqual([{ zone: "unica", matches: [expect.objectContaining({ participant_a_id: bad.participantAId, score: oriented })] }])

    const names = { p1: "Ana", p2: "Bea", p3: "Cata", p4: "Dora" }
    const html = renderToStaticMarkup(ZoneScoreNotices({ problems, names, format: "round_robin_with_final" }))
    expect(html).toContain("No se sabe quiénes pasan de la zona")
    expect(html).toContain(`${names[bad.participantAId as "p1"]} contra ${names[bad.participantBId as "p1"]}: ${oriented}`)
    expect(html).not.toContain("Dora")
  })

  it("con el marcador corregido no hay aviso, y tampoco si no cambia quiénes pasan", () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    expect(problemsOf(four("6-4 6-4").rows).problems).toEqual([])
    const { rows } = four("6-5 6-4")
    // p1 gana los tres: el marcador ilegible ya no decide nada.
    const clear = rows.map((m) =>
      [m.participantAId, m.participantBId].sort().join() === "p1,p3" ? { ...m, winnerId: "p1", score: m.participantAId === "p1" ? "6-0 6-0" : "0-6 0-6" } : m,
    )
    expect(problemsOf(clear).problems).toEqual([])
  })
})

describe("lostResults", () => {
  const zoneA = zoneAOf(6)
  const { ps, rows } = zonesPlayed(6, zoneA)
  const named = ps.map((p) => ({ ...p, name: `Jugador ${num(p.id)}` }))
  const before = [{ tiedIds: zoneA, pickedIds: [zoneA[0], zoneA[1]] }]
  let played = sync(FORMAT, ps, rows, rules(before))
  for (const id of ["main-2-0", "main-2-1"]) played = play(played, id, get(played, id).participantAId!)
  played = sync(FORMAT, ps, played, rules(before))
  played = play(played, "main-3-0", get(played, "main-3-0").participantAId!)
  const [semi1, final] = [get(played, "main-2-0"), get(played, "main-3-0")]

  it("lista las semifinales y la final que cambiarían de jugadores", () => {
    const after = withTieChoice(before, { tiedIds: zoneA, pickedIds: [zoneA[2], zoneA[1]] })
    expect(after).toHaveLength(1)
    const name = (id: string | null) => `Jugador ${num(id)}`
    expect(lostResults(FORMAT, named, played, rules(after))).toEqual([
      `Semifinal 1: ${name(semi1.participantAId)} y ${name(semi1.participantBId)}, 6-0 6-0`,
      `Final: ${name(final.participantAId)} y ${name(final.participantBId)}, 6-0 6-0`,
    ])
  })

  it("nada que avisar si no cambia quién juega, en eliminación directa o hasta 2026", () => {
    expect(lostResults(FORMAT, named, played, rules(before))).toEqual([])
    expect(lostResults("single_elimination", named, played, rules())).toEqual([])
    expect(lostResults(FORMAT, named, played, rules([], 2026))).toEqual([])
  })
})
