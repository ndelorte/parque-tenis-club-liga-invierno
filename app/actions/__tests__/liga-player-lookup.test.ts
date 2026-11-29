/* eslint-disable @typescript-eslint/no-explicit-any -- cliente simulado mínimo */
import { beforeEach, describe, expect, it, vi } from "vitest"

const isAdmin = vi.fn()
vi.mock("@/lib/auth/requireAdmin", () => ({ isRequestFromAdmin: () => isAdmin() }))

type Call = { table: string; op: string; args: unknown[] }
const calls: Call[] = []
let players: Array<{ id: string; first_name: string; last_name: string; display_name: string; active: boolean }> = []
let privates: Array<{ player_id: string; dni: string; birth_date: string | null }> = []
let failTable: string | null = null

// Constructor de consultas que registra cada operación y devuelve filas simuladas.
function builder(table: string) {
  const state: { filters: Array<[string, string, unknown]>; range?: [number, number] } = { filters: [] }
  const q: any = {
    select: () => q,
    order: () => q,
    limit: () => q,
    eq: (col: string, val: unknown) => (calls.push({ table, op: "eq", args: [col, val] }), state.filters.push(["eq", col, val]), q),
    in: (col: string, val: unknown[]) => (calls.push({ table, op: "in", args: [col, val] }), state.filters.push(["in", col, val]), q),
    range: (from: number, to: number) => ((state.range = [from, to]), q),
    then: (resolve: (v: unknown) => void) => {
      if (failTable === table) return resolve({ data: null, error: { message: "boom 12345678" } })
      let rows: any[] = table === "players" ? players : privates
      for (const [op, col, val] of state.filters) {
        if (op === "eq") rows = rows.filter((r) => r[col] === val)
        if (op === "in") rows = rows.filter((r) => (val as unknown[]).includes(r[col]))
      }
      if (state.range) rows = rows.slice(state.range[0], state.range[1] + 1)
      resolve({ data: rows, error: null })
    },
  }
  return q
}
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from: (t: string) => builder(t) }) }))

import { searchRegistrationPlayers } from "../liga-player-lookup"

beforeEach(() => {
  calls.length = 0
  isAdmin.mockResolvedValue(true)
  failTable = null
  players = [
    { id: "a", first_name: "Juan", last_name: "Pérez", display_name: "Pérez Juan", active: true },
    { id: "b", first_name: "María", last_name: "Gómez", display_name: "Gómez María", active: true },
    { id: "z", first_name: "Luis", last_name: "Baja", display_name: "Baja Luis", active: false },
  ]
  privates = [
    { player_id: "a", dni: "12345678", birth_date: "1990-05-04" },
    { player_id: "z", dni: "20333444", birth_date: "1980-01-01" },
  ]
})

describe("searchRegistrationPlayers", () => {
  it("rechaza si no es admin, sin tocar la base", async () => {
    isAdmin.mockResolvedValue(false)
    const r = await searchRegistrationPlayers({ query: "perez" })
    expect(r).toEqual({ success: false, error: "No autorizado" })
    expect(calls).toEqual([])
  })

  it("valida la entrada: largo máximo y tipo", async () => {
    expect((await searchRegistrationPlayers({ query: "a".repeat(61) })).success).toBe(false)
    expect((await searchRegistrationPlayers(null)).success).toBe(false)
    expect((await searchRegistrationPlayers({ query: 5 })).success).toBe(false)
  })

  it("con menos de 2 caracteres no consulta la base", async () => {
    expect(await searchRegistrationPlayers({ query: "p" })).toEqual({ success: true, players: [] })
    expect(calls).toEqual([])
  })

  it("busca por nombre sin tildes y completa DNI y fecha", async () => {
    const r = await searchRegistrationPlayers({ query: "perez" })
    expect(r).toEqual({
      success: true,
      players: [{ id: "a", firstName: "Juan", lastName: "Pérez", displayName: "Pérez Juan", dni: "12345678", birthDate: "1990-05-04" }],
    })
  })

  it("un jugador sin datos privados vuelve con DNI y fecha en null", async () => {
    const r = await searchRegistrationPlayers({ query: "gomez" })
    expect(r.success && r.players[0]).toMatchObject({ id: "b", dni: null, birthDate: null })
  })

  it("busca por DNI completo y devuelve a ese jugador", async () => {
    const r = await searchRegistrationPlayers({ query: "12.345.678" })
    expect(r.success && r.players.map((p) => p.id)).toEqual(["a"])
    expect(calls).toContainEqual({ table: "player_private", op: "eq", args: ["dni", "12345678"] })
  })

  it("un DNI de un jugador dado de baja no se ofrece: avisa solo con el nombre", async () => {
    const r = await searchRegistrationPlayers({ query: "20.333.444" })
    expect(r).toEqual({
      success: true,
      players: [],
      notice: "Este DNI es de Baja Luis, que está dado de baja. Reactivalo o unificá las fichas antes de aprobar la inscripción.",
    })
    expect(JSON.stringify(r)).not.toContain("1980")
  })

  it("por nombre no aparecen los dados de baja", async () => {
    const r = await searchRegistrationPlayers({ query: "baja" })
    expect(r).toEqual({ success: true, players: [] })
  })

  it("un DNI que no existe devuelve vacío", async () => {
    expect(await searchRegistrationPlayers({ query: "99999999" })).toEqual({ success: true, players: [] })
  })

  it("devuelve como mucho 8 resultados y solo consulta activos", async () => {
    players = Array.from({ length: 25 }, (_, i) => ({ id: `p${i}`, first_name: `N${i}`, last_name: "Garcia", display_name: `Garcia N${i}`, active: true }))
    const r = await searchRegistrationPlayers({ query: "garcia" })
    expect(r.success && r.players).toHaveLength(8)
    expect(calls).toContainEqual({ table: "players", op: "eq", args: ["active", true] })
  })

  it("el texto escrito nunca llega a un filtro de la base", async () => {
    await searchRegistrationPlayers({ query: "a%,b_(x)" })
    const sent = JSON.stringify(calls)
    expect(sent).not.toContain("a%,b_")
  })

  it("si falla una lectura devuelve un mensaje claro sin el detalle del error", async () => {
    failTable = "players"
    const r = await searchRegistrationPlayers({ query: "perez" })
    expect(r).toEqual({ success: false, error: "No pudimos buscar jugadores ahora." })
    failTable = "player_private"
    const r2 = await searchRegistrationPlayers({ query: "perez" })
    expect(r2).toEqual({ success: false, error: "No pudimos buscar jugadores ahora." })
    const r3 = await searchRegistrationPlayers({ query: "12345678" })
    expect(r3.success).toBe(false)
  })
})
