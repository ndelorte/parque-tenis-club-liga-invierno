import { beforeEach, describe, expect, it, vi } from "vitest"
import { CIRCUITO_FORMAT_SPEC } from "@/lib/circuito/formatSpec"
import { generateBracket } from "@/lib/circuito/generateBracket"
import { MIGRATION_033_MESSAGE } from "@/lib/circuito/pendingMigrations"
import { LostResultsError } from "@/lib/circuito/zoneTies"
import { writableClient, type Db, type Row } from "./writableDb"

// Empates de zona de punta a punta (S5): cargar los resultados, elegir y ver qué queda
// en el cuadro y en los puntos guardados.

const db = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, unknown>[]> }))
const from = (table: string) => writableClient(db.tables as Db).from(table)
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from }) }))
vi.mock("@/lib/supabase/public", () => ({ createPublicClient: () => ({ from }) }))

import { resolveCircuitoZoneTie, submitCircuitoMatchResult } from "../matches"

const people = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, seed: i + 1 }))

function draw(n: number, year = 2027) {
  const edition = { year, month: 3 }
  db.tables = {
    circuito_editions: [{ id: "e", ...edition }],
    circuito_categories: [{ id: "c", slug: "segunda", edition_id: "e", draw_size: n, circuito_editions: edition }],
    circuito_participants: people(n).map((p) => ({
      ...p, category_id: "c", player_id: `j${p.id.slice(1)}`, player_2_id: null, display_name: `Jugador ${p.id.slice(1)}`,
    })),
    circuito_matches: generateBracket(people(n), CIRCUITO_FORMAT_SPEC).rounds.flatMap((round, r) =>
      round.map((m, position) => ({
        id: `m${r + 1}-${position}`, category_id: "c", bracket: "main", round_number: r + 1, position, zone: m.group,
        participant_a_id: m.participantA?.id ?? null, participant_b_id: m.participantB?.id ?? null,
        winner_id: null, score: null, is_walkover: false, is_retirement: false, third_set_is_super_tiebreak: null,
        scheduled_date: null, scheduled_time: null, status: "pending",
      })),
    ),
    circuito_ranking_points: [],
    circuito_zone_tie_choices: [],
  }
}

const matches = () => db.tables.circuito_matches as (Row & { id: string; round_number: number; participant_a_id: string; participant_b_id: string; winner_id: string | null })[]
const matchOf = (a: string, b: string, round = 1) =>
  matches().find((m) => m.round_number === round && [m.participant_a_id, m.participant_b_id].includes(a) && [m.participant_a_id, m.participant_b_id].includes(b))!

async function win(winner: string, loser: string, { round = 1, confirmed = false } = {}) {
  const match = matchOf(winner, loser, round)
  await submitCircuitoMatchResult(match.id, match.participant_a_id === winner ? "6-4 6-4" : "4-6 4-6", false, confirmed)
}
const final = (round = 2) => {
  const { participant_a_id, participant_b_id, winner_id } = matches().find((m) => m.round_number === round)!
  return [participant_a_id, participant_b_id, winner_id]
}
const saved = () => Object.fromEntries(db.tables.circuito_ranking_points.map((r) => [r.player_id, r.points]))

// p1, p2 y p3 se ganan en ronda y le ganan a p4 (y a p5).
async function tripleTie(n: number, year?: number) {
  draw(n, year)
  await win("p1", "p2")
  await win("p2", "p3")
  await win("p3", "p1")
  for (const last of n === 5 ? ["p4", "p5"] : ["p4"]) for (const p of ["p1", "p2", "p3"]) await win(p, last)
  if (n === 5) await win("p4", "p5")
}
const TIED = ["p1", "p2", "p3"]

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {})
})

describe("resolveCircuitoZoneTie", () => {
  it("4 inscriptos: la final espera, y con la elección se completa y suman los puntos", async () => {
    await tripleTie(4)
    expect(final()).toEqual([null, null, null])
    expect(saved()).toEqual({})

    await resolveCircuitoZoneTie("c", { tiedIds: TIED, pickedIds: ["p3", "p2"] })
    expect(final()).toEqual(["p3", "p2", null])
    expect(saved()).toEqual({ j3: 650, j2: 650, j1: 50, j4: 50 })
    expect(db.tables.circuito_zone_tie_choices).toEqual([
      expect.objectContaining({ category_id: "c", zone: "unica", tied_ids: TIED, picked_ids: ["p3", "p2"] }),
    ])
  })

  it("5 inscriptos: el primero es campeón y el segundo subcampeón", async () => {
    await tripleTie(5)
    expect(saved()).toEqual({})
    await resolveCircuitoZoneTie("c", { tiedIds: TIED, pickedIds: ["p2", "p1"] })
    expect(saved()).toEqual({ j2: 1000, j1: 650, j3: 50, j4: 50, j5: 50 })
  })

  it("cambiar la elección pisa la anterior", async () => {
    await tripleTie(4)
    await resolveCircuitoZoneTie("c", { tiedIds: TIED, pickedIds: ["p3", "p2"] })
    await resolveCircuitoZoneTie("c", { tiedIds: TIED, pickedIds: ["p1", "p2"] })
    expect(db.tables.circuito_zone_tie_choices).toHaveLength(1)
    expect(final()).toEqual(["p1", "p2", null])
  })

  it("con la final jugada, avisa qué se borra y no toca nada hasta confirmarlo", async () => {
    await tripleTie(4)
    await resolveCircuitoZoneTie("c", { tiedIds: TIED, pickedIds: ["p3", "p2"] })
    await win("p3", "p2", { round: 2 })
    const change = { tiedIds: TIED, pickedIds: ["p3", "p1"] }
    const error = await resolveCircuitoZoneTie("c", change).catch((e) => e)
    expect(error).toBeInstanceOf(LostResultsError)
    expect(error.results).toEqual(["Final: Jugador 3 y Jugador 2, 6-4 6-4"])
    expect(final()).toEqual(["p3", "p2", "p3"])
    expect(db.tables.circuito_zone_tie_choices[0].picked_ids).toEqual(["p3", "p2"])

    await resolveCircuitoZoneTie("c", change, true)
    expect(final()).toEqual(["p3", "p1", null])
  })

  it("con los mismos dos en otro orden, la final jugada queda", async () => {
    await tripleTie(4)
    await resolveCircuitoZoneTie("c", { tiedIds: TIED, pickedIds: ["p3", "p2"] })
    await win("p3", "p2", { round: 2 })
    await resolveCircuitoZoneTie("c", { tiedIds: TIED, pickedIds: ["p2", "p3"] })
    expect(final()).toEqual(["p3", "p2", "p3"])
  })

  it("si los empatados ya no son esos, o elige mal, no guarda", async () => {
    await tripleTie(4)
    await expect(resolveCircuitoZoneTie("c", { tiedIds: ["p1", "p2", "p4"], pickedIds: ["p1", "p2"] })).rejects.toThrow("ya no son los mismos")
    await expect(resolveCircuitoZoneTie("c", { tiedIds: TIED, pickedIds: ["p1"] })).rejects.toThrow("persona distinta")
    await expect(resolveCircuitoZoneTie("c", { tiedIds: TIED, pickedIds: ["p1", "p4"] })).rejects.toThrow("persona distinta")
    expect(db.tables.circuito_zone_tie_choices).toEqual([])
  })

  it("sin la migración 033 avisa, y la zona sigue a definir", async () => {
    await tripleTie(4)
    delete (db.tables as Partial<Db>).circuito_zone_tie_choices
    await expect(resolveCircuitoZoneTie("c", { tiedIds: TIED, pickedIds: ["p1", "p2"] })).rejects.toThrow(MIGRATION_033_MESSAGE)
    expect(final()).toEqual([null, null, null])
  })

  it("en 2026 no hay nada para elegir: ya definió la preclasificación", async () => {
    await tripleTie(4, 2026)
    expect(final()).toEqual(["p1", "p2", null])
    await expect(resolveCircuitoZoneTie("c", { tiedIds: TIED, pickedIds: ["p3", "p2"] })).rejects.toThrow("no hay empates")
  })
})

describe("cambiar un resultado de zona", () => {
  it("con la final jugada avisa cuál se borra; confirmado, la borra", async () => {
    draw(4)
    for (const [w, l] of [["p1", "p2"], ["p1", "p3"], ["p1", "p4"], ["p2", "p3"], ["p2", "p4"], ["p3", "p4"]]) await win(w, l)
    await win("p1", "p2", { round: 2 })
    // p3 le gana a p2 y a p4: pasa a segundo.
    const { id, participant_a_id } = matchOf("p2", "p3")
    const score = participant_a_id === "p3" ? "6-0 6-0" : "0-6 0-6"
    const error = await submitCircuitoMatchResult(id, score, false).catch((e) => e)
    expect(error).toBeInstanceOf(LostResultsError)
    expect(matchOf("p2", "p3").winner_id).toBe("p2")
    await submitCircuitoMatchResult(id, score, false, true)
    expect(final()).toEqual(["p1", "p3", null])
  })

  it("la elección deja de valer si los empatados son otros", async () => {
    await tripleTie(4)
    await resolveCircuitoZoneTie("c", { tiedIds: TIED, pickedIds: ["p3", "p2"] })
    await win("p4", "p3")
    expect(final()).toEqual(["p1", "p2", null])
  })

  it("en 2026 se guarda y rearma como siempre, sin preguntar", async () => {
    draw(4, 2026)
    for (const [w, l] of [["p1", "p2"], ["p1", "p3"], ["p1", "p4"], ["p2", "p3"], ["p2", "p4"], ["p3", "p4"]]) await win(w, l)
    await win("p1", "p2", { round: 2 })
    const { id, participant_a_id } = matchOf("p2", "p3")
    await submitCircuitoMatchResult(id, participant_a_id === "p3" ? "6-0 6-0" : "0-6 0-6", false)
    expect(final()).toEqual(["p1", "p3", null])
  })
})
