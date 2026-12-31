import { beforeEach, describe, expect, it, vi } from "vitest"
import { MIGRATION_039_WALKOVER_MESSAGE } from "@/lib/circuito/pendingMigrations"

type Row = Record<string, unknown>
const state = vi.hoisted(() => ({ tables: {} as Record<string, Row[]>, missing: [] as string[], admin: true, updateError: "", credit: vi.fn() }))

// Supabase en memoria. `missing`: columnas que todavía no existen.
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      let payload: Row | null = null
      const filters: ((r: Row) => boolean)[] = []
      const used: string[] = []
      const run = () => {
        if ([...used, ...Object.keys(payload ?? {})].some((c) => state.missing.includes(c))) return { data: null, error: { code: "PGRST204", message: "" } }
        if (payload && state.updateError) return { data: null, error: { code: state.updateError, message: "" } }
        const rows = state.tables[table].filter((r) => filters.every((f) => f(r)))
        if (payload) rows.forEach((r) => Object.assign(r, payload))
        return { data: rows, error: null }
      }
      const api = {
        select: () => api,
        limit: () => api,
        update: (p: Row) => ((payload = p), api),
        eq: (c: string, v: unknown) => (used.push(c), filters.push((r) => r[c] === v), api),
        neq: (c: string, v: unknown) => (filters.push((r) => r[c] !== v), api),
        maybeSingle: async () => {
          const { data, error } = run()
          return { data: data?.[0] ?? null, error }
        },
        then: (res: (v: unknown) => unknown) => Promise.resolve(run()).then(res),
      }
      return api
    },
  }),
}))
vi.mock("next/cache", () => ({ revalidatePath: () => {} }))
vi.mock("@/lib/auth/requireAdmin", () => ({ isRequestFromAdmin: async () => state.admin }))
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }))
vi.mock("@/lib/data/parque-coin/credit", () => ({ creditCoinsLater: state.credit }))

import { setInterparqueProfile, updateInterparqueMatchResult } from "../interparque"

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`
const match = () => state.tables.interparque_matches[0]
const player = (n: number) => state.tables.interparque_players.find((p) => p.id === id(n))!

beforeEach(() => {
  state.admin = true
  state.missing = []
  state.updateError = ""
  state.credit.mockReset()
  state.tables = {
    interparque_matches: [{ id: "m", player_a_id: "a", player_b_id: "b", status: "scheduled", is_walkover: false }],
    interparque_players: [
      { id: id(1), edition_id: "e", player_id: null, first_name: "Ana", last_name: "Gómez" },
      { id: id(2), edition_id: "e", player_id: id(12), first_name: "Luis", last_name: "Paz" },
      { id: id(3), edition_id: "otra", player_id: null, first_name: "Ana", last_name: "Gómez" },
    ],
    players: [{ id: id(11), active: true }, { id: id(12), active: true }, { id: id(13), active: false }],
  }
})

describe("marca de W.O.", () => {
  it("se guarda con el 6-0 6-0, sin cambiar los puntos, y se saca al corregir", async () => {
    expect(await updateInterparqueMatchResult("m", "0-6 0-6", true)).toEqual({ ok: true })
    const { is_walkover, ...walkover } = match()
    expect(is_walkover).toBe(true)
    expect(walkover).toMatchObject({ status: "completed", winner_player_id: "b", points_a: 0, points_b: 15 })
    expect(await updateInterparqueMatchResult("m", "0-6 0-6")).toEqual({ ok: true })
    expect(match()).toEqual({ ...walkover, is_walkover: false })
    expect(state.credit).toHaveBeenCalledTimes(2)
  })

  it("con otro marcador se rechaza", async () => {
    expect(await updateInterparqueMatchResult("m", "6-0 6-1", true)).toMatchObject({ ok: false })
    expect(match().status).toBe("scheduled")
  })

  it("sin la migración 039 guarda el resultado igual y avisa solo si se pidió la marca", async () => {
    state.missing = ["is_walkover"]
    expect(await updateInterparqueMatchResult("m", "6-0 6-0", true)).toEqual({ ok: true, notice: MIGRATION_039_WALKOVER_MESSAGE })
    expect(match()).toMatchObject({ status: "completed", winner_player_id: "a" })
    expect(await updateInterparqueMatchResult("m", "6-2 6-0")).toEqual({ ok: true })
  })
})

describe("ficha de un jugador", () => {
  it("se elige, se cambia y se quita, y cada vez acredita", async () => {
    expect(await setInterparqueProfile(id(1), id(11))).toEqual({ ok: true })
    expect(player(1).player_id).toBe(id(11))
    expect(await setInterparqueProfile(id(1), null)).toEqual({ ok: true })
    expect(player(1).player_id).toBeNull()
    expect(state.credit).toHaveBeenCalledTimes(2)
  })

  it("no puede ser la de dos jugadores de la misma edición; en otra edición sí", async () => {
    expect(await setInterparqueProfile(id(1), id(12))).toEqual({ ok: false, error: "Esa ficha ya es la de Luis Paz en esta edición." })
    expect(player(1).player_id).toBeNull()
    expect(await setInterparqueProfile(id(3), id(12))).toEqual({ ok: true })
  })

  it("si otro la eligió a la vez, el índice único la rechaza con un mensaje claro", async () => {
    state.updateError = "23505"
    expect(await setInterparqueProfile(id(1), id(11))).toEqual({ ok: false, error: "Esa ficha ya es la de otro jugador de esta edición." })
  })

  it("rechaza una ficha inactiva, que no existe o con un id inválido", async () => {
    for (const profile of [id(13), id(99), "1,2"]) expect(await setInterparqueProfile(id(1), profile)).toMatchObject({ ok: false })
    expect(await setInterparqueProfile(id(98), null)).toMatchObject({ ok: false })
    expect(player(1).player_id).toBeNull()
  })

  it("sin permiso o sin la migración 024 no cambia nada", async () => {
    state.missing = ["player_id"]
    expect(await setInterparqueProfile(id(1), id(11))).toMatchObject({ ok: false, error: expect.stringContaining("024") })
    state.admin = false
    expect(await setInterparqueProfile(id(1), id(11))).toEqual({ ok: false, error: "No autorizado." })
  })
})
