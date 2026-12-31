import { beforeEach, expect, it, vi } from "vitest"
import { CIRCUITO_FORMAT_SPEC } from "@/lib/circuito/formatSpec"
import { generateBracket } from "@/lib/circuito/generateBracket"
import { writableClient, type Db } from "./writableDb"

// El resultado ya se guardó y falla algo de lo que sigue: hay que decirlo, y recalcular el
// ranking igual.

const state = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, unknown>[]>, sync: vi.fn() }))
const from = (table: string) => writableClient(state.tables as Db).from(table)
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from }) }))
vi.mock("@/lib/supabase/public", () => ({ createPublicClient: () => ({ from }) }))
vi.mock("../bracket", async (original) => ({ ...(await original<object>()), syncSingleEliminationBracket: state.sync }))

import { submitCircuitoMatchResult } from "../matches"
import { getParticipantShownNames } from "../participants"

const people = Array.from({ length: 8 }, (_, i) => ({ id: `p${i + 1}`, seed: i + 1 }))

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {})
  state.sync.mockReset()
  const edition = { year: 2027, month: 3 }
  state.tables = {
    circuito_editions: [{ id: "e", ...edition }],
    circuito_categories: [{ id: "c", slug: "segunda", edition_id: "e", draw_size: 8, circuito_editions: edition }],
    circuito_participants: people.map((p) => ({
      ...p, category_id: "c", player_id: `j${p.seed}`, player_2_id: null, display_name: `Jugador ${p.seed}`,
    })),
    circuito_matches: generateBracket(people, CIRCUITO_FORMAT_SPEC).rounds.flatMap((round, r) =>
      round.map((m, position) => ({
        id: `m${r + 1}-${position}`, category_id: "c", bracket: "main", round_number: r + 1, position, zone: null,
        participant_a_id: m.participantA?.id ?? null, participant_b_id: m.participantB?.id ?? null,
        winner_id: null, score: null, is_walkover: false, is_retirement: false, third_set_is_super_tiebreak: null,
        scheduled_date: null, scheduled_time: null, status: "pending",
      })),
    ),
    circuito_ranking_points: [],
  }
})
const submit = () => submitCircuitoMatchResult("m1-0", "6-4 6-4", false).then(() => null, (e: Error) => e.message)

it("si falla el repechaje, dice que el resultado quedó y recalcula el ranking", async () => {
  state.sync.mockRejectedValue(new Error("El repechaje se borró: tocá «Actualizar repechaje» para rehacerlo."))
  expect(await submit()).toBe(
    "El resultado quedó guardado. Falló la actualización del cuadro. El repechaje se borró: tocá «Actualizar repechaje» para rehacerlo. Volvé a guardarlo para reintentar.",
  )
  expect(state.tables.circuito_matches[0]).toMatchObject({ winner_id: "p1", score: "6-4 6-4" })
  expect(state.tables.circuito_ranking_points.map((r) => r.player_id)).toEqual(["j1", "j8"])
})

it("si fallan las dos cosas, lo dice en un solo mensaje", async () => {
  state.sync.mockRejectedValue(new Error("Error al leer el cuadro: x."))
  delete (state.tables as Partial<Db>).circuito_ranking_points
  expect(await submit()).toBe(
    "El resultado quedó guardado. Falló la actualización del cuadro. Error al leer el cuadro: x. Falló el recálculo del ranking. Volvé a guardarlo para reintentar.",
  )
})

it("si no falla nada, no avisa nada", async () => {
  expect(await submit()).toBeNull()
})

it("getParticipantShownNames: si no puede leer las fichas, lo dice en vez de mostrar otros nombres", async () => {
  const pair = [{ id: "p", player_id: "j1", player_2_id: "j2", display_name: "Rivas Ana / Salas Eva" }] as never
  await expect(getParticipantShownNames(pair, "dobles")).rejects.toThrow("No se pudieron leer los nombres de las parejas (PGRST205).")
})
