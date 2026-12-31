import { describe, expect, it, vi } from "vitest"
import type { DbMmMatch, DbMmParticipant } from "@/lib/data/mid-master/types"
import { calculateZoneStandings } from "../calculateZoneStandings"
import { buildMasterZone, masterScoreProblems, masterZoneTies, pendingTie } from "../masterZones"

const people = (...ids: string[]): DbMmParticipant[] => ids.map((id) => ({ id, category_id: "c", name: id, group_name: "A" }))
let n = 0
const m = (a: string, b: string, winner: string | null, score: string | null, over: Partial<DbMmMatch> = {}): DbMmMatch => ({
  id: `m${n++}`,
  category_id: "c",
  group_id: "ga",
  phase: "group",
  participant_1_id: a,
  participant_2_id: b,
  winner_participant_id: winner,
  scheduled_date: null,
  scheduled_time: null,
  score,
  status: winner ? "played" : "pending",
  ...over,
})
const rules = (year: number, tieChoices: { tiedIds: string[]; pickedIds: string[] }[] = []) => ({ year, tieChoices })

// Cada uno ganó uno y perdió uno, con los mismos sets y games.
const circular = [m("a", "b", "a", "6-4 6-4"), m("b", "c", "b", "6-4 6-4"), m("a", "c", "c", "4-6 4-6")]
const order = (zone: { standings: { participantId: string }[] }) => zone.standings.map((r) => r.participantId)

describe("Master hasta 2026: igual que como se jugó", () => {
  it.each([
    ["empate circular", circular],
    ["a medio jugar", circular.slice(0, 1)],
    ["un W.O. y un partido sin resultado", [m("a", "b", "b", "0-6 0-6", { is_walkover: true }), m("b", "c", null, null)]],
  ])("%s: la tabla de calculateZoneStandings y los dos de arriba", (_, matches) => {
    const zone = buildMasterZone(people("a", "b", "c"), matches, rules(2026, [{ tiedIds: ["a", "b", "c"], pickedIds: ["c", "b"] }]))
    expect(zone.standings).toEqual(calculateZoneStandings(people("a", "b", "c"), matches))
    expect(zone.firstTwo).toEqual(order(zone).slice(0, 2))
    expect(zone.tie).toBeNull()
  })

  it("el empate de tres sigue saliendo por el orden de carga", () => {
    expect(order(buildMasterZone(people("a", "b", "c"), circular, rules(2026)))).toEqual(["a", "b", "c"])
    expect(calculateZoneStandings(people("a", "b", "c"), circular).map((r) => [r.position, r.won, r.setsDiff, r.gamesDiff, r.advances])).toEqual([
      [1, 1, 0, 0, true],
      [2, 1, 0, 0, true],
      [3, 1, 0, 0, false],
    ])
  })
})

describe("Master desde 2027: el mismo cálculo que los torneos mensuales", () => {
  it("un empate de tres en el primero queda a definir y no pasa nadie", () => {
    const zone = buildMasterZone(people("a", "b", "c"), circular, rules(2027))
    expect(zone.firstTwo).toEqual([null, null])
    expect(pendingTie(zone)?.toSorted()).toEqual(["a", "b", "c"])
    expect(zone.standings.map((r) => [r.position, r.advances])).toEqual([[1, false], [1, false], [1, false]])
  })

  it("con lo elegido pasan esos dos, en ese orden", () => {
    const zone = buildMasterZone(people("a", "b", "c"), circular, rules(2027, [{ tiedIds: ["c", "a", "b"], pickedIds: ["c", "b"] }]))
    expect(zone.firstTwo).toEqual(["c", "b"])
    expect(pendingTie(zone)).toBeNull()
    expect(zone.standings.map((r) => [r.participantId, r.position, r.advances])).toEqual([["c", 1, true], ["b", 2, true], ["a", 3, false]])
  })

  it("empate en el segundo: el primero ya pasa", () => {
    const zone = buildMasterZone(
      people("x", "a", "b", "c"),
      [...circular, m("x", "a", "x", "6-0 6-0"), m("x", "b", "x", "6-0 6-0"), m("x", "c", "x", "6-0 6-0")],
      rules(2027),
    )
    expect(zone.firstTwo).toEqual(["x", null])
    expect(zone.tie).toMatchObject({ places: [2], pickedIds: null })
    expect(zone.standings.filter((r) => r.advances).map((r) => r.participantId)).toEqual(["x"])
  })

  it("con partidos por jugar nadie pasó todavía, y la tabla marca los dos de arriba", () => {
    const zone = buildMasterZone(people("a", "b", "c"), circular.slice(0, 1), rules(2027))
    expect(zone.firstTwo).toEqual([null, null])
    expect(zone.standings.map((r) => r.advances)).toEqual([true, true, false])
    expect(pendingTie(zone)).toBeNull()
  })

  it("un W.O. suma 6-0 6-0, también con el estado viejo", () => {
    const wo = [m("a", "b", "a", "6-0 6-0", { is_walkover: true }), m("a", "c", "a", "6-0 6-0", { status: "walkover" }), m("b", "c", "b", "6-1 6-1")]
    const zone = buildMasterZone(people("a", "b", "c"), wo, rules(2027))
    expect(zone.standings[0]).toMatchObject({ participantId: "a", won: 2, setsDiff: 4, gamesDiff: 24 })
    expect(zone.firstTwo).toEqual(["a", "b"])
  })
})

describe("un marcador que no se puede contar («6-5 6-4»)", () => {
  // Los tres con un ganado y un perdido: deciden los sets y games.
  const unreadable = [m("a", "b", "a", "6-5 6-4"), ...circular.slice(1)]
  const clear = buildMasterZone(people("x", "y"), [m("x", "y", "x", "6-0 6-0")], rules(2027))

  it("desde 2027 dice quiénes dependen de él y qué partido corregir, sin preguntar un empate", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {})
    const zone = buildMasterZone(people("a", "b", "c"), unreadable, rules(2027))
    log.mockRestore()
    expect(zone.firstTwo).toEqual([null, null])
    expect(zone.tie).toBeNull()
    expect(zone.pendingScore?.ids.toSorted()).toEqual(["a", "b", "c"])
    expect(masterScoreProblems(clear, zone)).toEqual([
      { zone: "B", matches: [expect.objectContaining({ participant_a_id: "a", participant_b_id: "b", score: "6-5 6-4" })] },
    ])
  })

  it("no avisa con los marcadores bien, ni hasta 2026", () => {
    expect(masterScoreProblems(clear, buildMasterZone(people("a", "b", "c"), circular, rules(2027)))).toEqual([])
    expect(buildMasterZone(people("a", "b", "c"), unreadable, rules(2026)).pendingScore).toBeNull()
  })
})

it("masterZoneTies: los de cada zona con su nombre", () => {
  const tied = buildMasterZone(people("a", "b", "c"), circular, rules(2027))
  const clear = buildMasterZone(people("a", "b", "c"), [], rules(2027))
  expect(masterZoneTies(clear, tied)).toEqual([{ zone: "B", tie: tied.tie }])
})
