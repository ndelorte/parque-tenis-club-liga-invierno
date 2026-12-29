import { describe, expect, it } from "vitest"
import { calculateZoneStandings } from "../../../mid-master/calculateZoneStandings"
import type { DbMmGroup, DbMmMatch, DbMmParticipant } from "../../../data/mid-master/types"
import { compareMasterStandings, masterRevertCsv, planMasterWalkovers } from "../masterWalkovers"

const match = (id: string, a: string, b: string, score: string, winner: string | null = a): DbMmMatch => ({
  id,
  category_id: "c",
  group_id: "g",
  phase: "group",
  participant_1_id: a,
  participant_2_id: b,
  winner_participant_id: winner,
  scheduled_date: null,
  scheduled_time: null,
  score,
  status: "played",
})
const participants: DbMmParticipant[] = ["a", "b", "c"].map((id) => ({ id, category_id: "c", name: id, group_name: "A" }))
const groups: DbMmGroup[] = [{ id: "g", category_id: "c", name: "A" }]
const zone = [match("1", "a", "b", "6-0 6-0"), match("2", "b", "c", "6-4 6-4"), match("3", "c", "a", "6-3 6-3")]
const yes = (matchId: string) => ({ matchId, isWalkover: true })

describe("marcar WO en una zona", () => {
  it("no cambia la tabla ni los clasificados", () => {
    const { toMark } = planMasterWalkovers([yes("1")], zone)
    expect(toMark).toHaveLength(1)
    const after = zone.map((m) => (m.id === "1" ? { ...m, is_walkover: true } : m))
    const before = calculateZoneStandings(participants, zone)
    expect(calculateZoneStandings(participants, after)).toEqual(before)
    expect(before.filter((r) => r.advances)).toHaveLength(2)
    expect(before.find((r) => r.participantId === "a")).toMatchObject({ played: 2, won: 1 })
    expect(compareMasterStandings(groups, participants, zone, toMark)).toEqual([])
  })
})

describe("planMasterWalkovers", () => {
  it.each([
    ["no existe", undefined, /no existe/],
    ["ya es WO", { ...zone[0], is_walkover: true }, /ya está marcado/],
    ["otro marcador", match("1", "a", "b", "6-1 6-0"), /ya no coincide/],
    ["sin ganador", match("1", "a", "b", "6-0 6-0", null), /no tiene ganador/],
    ["ganador incoherente", match("1", "a", "b", "0-6 0-6"), /no coincide con el marcador/],
  ])("saltea: %s", (_, row, problem) => {
    const plan = planMasterWalkovers([yes("1")], row ? [row] : [])
    expect(plan.toMark).toEqual([])
    expect(plan.checks[0].problem).toMatch(problem)
  })

  it("valida las filas con N sin marcarlas", () => {
    expect(planMasterWalkovers([{ matchId: "1", isWalkover: false }], zone)).toEqual({
      checks: [{ matchId: "1", requested: false, problem: null }],
      toMark: [],
    })
  })

  it("guarda el estado anterior en la reversión", () => {
    expect(masterRevertCsv([zone[0]])).toBe(
      "id,score,is_walkover,status,winner_participant_id\n1,6-0 6-0,false,played,a\n",
    )
  })
})
