/* eslint-disable @typescript-eslint/no-explicit-any -- cliente simulado mínimo */
import { beforeEach, describe, expect, it, vi } from "vitest"

const isAdmin = vi.fn()
vi.mock("@/lib/auth/admin", () => ({ isAdminUser: () => isAdmin() }))
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: {} } }) } }),
}))
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))

type Result = { data?: any; error?: { code?: string; message?: string } | null }
// Un arreglo es una cola: cada lectura toma el siguiente y el último se repite.
let results: Record<string, Result | Result[]> = {}
const writes: Array<{ table: string; op: string; payload: unknown; filters: Array<[string, unknown]> }> = []

function builder(table: string) {
  const filters: Array<[string, unknown]> = []
  let op = "select"
  const q: any = {
    select: () => q,
    update: (payload: unknown) => ((op = "update"), writes.push({ table, op, payload, filters }), q),
    delete: () => ((op = "delete"), writes.push({ table, op, payload: undefined, filters }), q),
    insert: (payload: unknown) => ((op = "insert"), writes.push({ table, op, payload, filters }), q),
    eq: (col: string, val: unknown) => (filters.push([col, val]), q),
    in: () => q,
    or: () => q,
    order: () => q,
    limit: () => q,
    single: () => q,
    maybeSingle: () => q,
    then: (resolve: (v: unknown) => void) => {
      const entry = results[`${table}.${op}`]
      const r = (Array.isArray(entry) ? (entry.length > 1 ? entry.shift() : entry[0]) : entry) ?? { data: [], error: null }
      resolve({ data: r.data ?? null, error: r.error ?? null })
    },
  }
  return q
}
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from: (t: string) => builder(t) }) }))

import { setCategoryPlayoffFormat, upsertPlayoffSeries } from "../admin"

const CAT = "11111111-1111-4111-8111-111111111111"
const A = "22222222-2222-4222-8222-222222222222"
const B = "33333333-3333-4333-8333-333333333333"
const C = "44444444-4444-4444-8444-444444444444"

const EIGHT_TEAMS = { data: Array.from({ length: 8 }, (_, i) => ({ id: `t${i}` })) }

beforeEach(() => {
  isAdmin.mockReturnValue(true)
  results = { "teams.select": EIGHT_TEAMS }
  writes.length = 0
})

describe("setCategoryPlayoffFormat", () => {
  it("rechaza a quien no es admin sin escribir", async () => {
    isAdmin.mockReturnValue(false)
    const r = await setCategoryPlayoffFormat({ categoryId: CAT, format: "semifinal", placementMode: "pairs" })
    expect(r).toEqual({ success: false, error: "No autorizado" })
    expect(writes).toEqual([])
  })

  it("valida con Zod: id no uuid y formato desconocido", async () => {
    const bad1 = await setCategoryPlayoffFormat({ categoryId: "x", format: "semifinal", placementMode: "pairs" })
    const bad2 = await setCategoryPlayoffFormat({ categoryId: CAT, format: "otro" as any, placementMode: "pairs" })
    const bad3 = await setCategoryPlayoffFormat({ categoryId: CAT, format: null, placementMode: "x" as any })
    expect([bad1, bad2, bad3].every((r) => !r.success)).toBe(true)
    expect(writes).toEqual([])
  })

  const SIX_TEAMS = { data: Array.from({ length: 6 }, (_, i) => ({ id: `t${i}` })) }

  it("con fixture regular y un formato que cambia y no alcanza, rechaza sin escribir ni borrar horarios", async () => {
    results["teams.select"] = SIX_TEAMS
    results["rounds.select"] = { data: [{ id: "r1" }] }
    results["categories.select"] = { data: { playoff_format: "semifinal" } }
    const r = await setCategoryPlayoffFormat({ categoryId: CAT, format: "quarterfinal_8", placementMode: "pairs" })
    expect(r).toEqual({ success: false, error: "Este formato necesita 8 equipos y la categoría tiene 6. Elegí otro formato." })
    expect(writes).toEqual([])
  })

  it("sin fixture regular permite cualquier formato, aun sin equipos", async () => {
    results["teams.select"] = { data: [] }
    results["rounds.select"] = { data: [] }
    results["categories.select"] = { data: { playoff_format: null } }
    results["categories.update"] = { data: [{ id: CAT }] }
    const r = await setCategoryPlayoffFormat({ categoryId: CAT, format: "quarterfinal_8", placementMode: "pairs" })
    expect(r.success).toBe(true)
  })

  it("con fixture y el mismo formato, cambiar solo el modo no se bloquea", async () => {
    results["teams.select"] = SIX_TEAMS
    results["rounds.select"] = { data: [{ id: "r1" }] }
    results["categories.select"] = { data: { playoff_format: "quarterfinal_8" } }
    results["categories.update"] = { data: [{ id: CAT }] }
    const r = await setCategoryPlayoffFormat({ categoryId: CAT, format: "quarterfinal_8", placementMode: "triangular" })
    expect(r.success).toBe(true)
  })

  it("con fixture, volver a automático permite", async () => {
    results["teams.select"] = SIX_TEAMS
    results["rounds.select"] = { data: [{ id: "r1" }] }
    results["categories.select"] = { data: { playoff_format: "quarterfinal_8" } }
    results["categories.update"] = { data: [{ id: CAT }] }
    const r = await setCategoryPlayoffFormat({ categoryId: CAT, format: null, placementMode: "pairs" })
    expect(r.success).toBe(true)
  })

  it("con fixture y justo los equipos que pide el formato lo guarda", async () => {
    results["teams.select"] = { data: Array.from({ length: 4 }, (_, i) => ({ id: `t${i}` })) }
    results["rounds.select"] = { data: [{ id: "r1" }] }
    results["categories.select"] = { data: { playoff_format: null } }
    results["categories.update"] = { data: [{ id: CAT }] }
    const r = await setCategoryPlayoffFormat({ categoryId: CAT, format: "semifinal", placementMode: "pairs" })
    expect(r.success).toBe(true)
  })

  it("si falla la lectura de rondas, rechaza sin escribir", async () => {
    results["rounds.select"] = { error: { code: "XX000", message: "boom" } }
    results["categories.select"] = { data: { playoff_format: null } }
    const r = await setCategoryPlayoffFormat({ categoryId: CAT, format: "final", placementMode: "pairs" })
    expect(r.success).toBe(false)
    expect(writes).toEqual([])
  })

  it("guarda formato y modo; null = automático", async () => {
    results["categories.select"] = { data: { playoff_format: null } }
    results["categories.update"] = { data: [{ id: CAT }] }
    const r = await setCategoryPlayoffFormat({ categoryId: CAT, format: null, placementMode: "triangular" })
    expect(r).toMatchObject({ success: true, clearedSlotSchedules: 0 })
    expect(writes.some((w) => w.table === "playoff_slot_schedules")).toBe(false)
    expect(writes[0]).toMatchObject({
      table: "categories",
      op: "update",
      payload: { playoff_format: null, placement_mode: "triangular" },
      filters: [["id", CAT]],
    })
  })

  it("sin la migración 021 devuelve el aviso (42703 y PGRST204)", async () => {
    for (const code of ["42703", "PGRST204"]) {
      results["categories.update"] = { error: { code, message: "column" } }
      const r = await setCategoryPlayoffFormat({ categoryId: CAT, format: "final", placementMode: "pairs" })
      expect(r).toEqual({ success: false, error: "Falta correr la migración 021 en Supabase antes de elegir el formato." })
    }
  })

  it("si el formato cambia, borra los horarios de cruce de la categoría y dice cuántos", async () => {
    results["categories.select"] = { data: { playoff_format: "semifinal" } }
    results["categories.update"] = { data: [{ id: CAT }] }
    results["playoff_slot_schedules.delete"] = { data: [{ id: "a" }, { id: "b" }, { id: "c" }] }
    const r = await setCategoryPlayoffFormat({ categoryId: CAT, format: "quarterfinal_8", placementMode: "pairs" })
    expect(r).toMatchObject({ success: true, clearedSlotSchedules: 3 })
    expect(writes.find((w) => w.table === "playoff_slot_schedules")).toMatchObject({ op: "delete", filters: [["category_id", CAT]] })
  })

  it("pasar de automático (null) a un formato también cuenta como cambio", async () => {
    results["categories.select"] = { data: { playoff_format: null } }
    results["categories.update"] = { data: [{ id: CAT }] }
    results["playoff_slot_schedules.delete"] = { data: [{ id: "a" }] }
    const r = await setCategoryPlayoffFormat({ categoryId: CAT, format: "final", placementMode: "pairs" })
    expect(r).toMatchObject({ success: true, clearedSlotSchedules: 1 })
  })

  it("pasar a automático (null) también borra los horarios", async () => {
    results["categories.select"] = { data: { playoff_format: "semifinal" } }
    results["categories.update"] = { data: [{ id: CAT }] }
    results["playoff_slot_schedules.delete"] = { data: [{ id: "a" }, { id: "b" }] }
    const r = await setCategoryPlayoffFormat({ categoryId: CAT, format: null, placementMode: "pairs" })
    expect(r).toMatchObject({ success: true, clearedSlotSchedules: 2 })
    expect(writes.find((w) => w.table === "playoff_slot_schedules")).toMatchObject({ op: "delete" })
  })

  it("cambiar solo el modo de partidos por puesto no borra horarios", async () => {
    results["categories.select"] = { data: { playoff_format: "final" } }
    results["categories.update"] = { data: [{ id: CAT }] }
    const r = await setCategoryPlayoffFormat({ categoryId: CAT, format: "final", placementMode: "triangular" })
    expect(r).toMatchObject({ success: true, clearedSlotSchedules: 0 })
    expect(writes.some((w) => w.table === "playoff_slot_schedules")).toBe(false)
  })

  it("sin la migración 022 el cambio de formato igual se guarda", async () => {
    results["categories.select"] = { data: { playoff_format: "final" } }
    results["categories.update"] = { data: [{ id: CAT }] }
    results["playoff_slot_schedules.delete"] = { error: { code: "42P01", message: "no existe" } }
    const r = await setCategoryPlayoffFormat({ categoryId: CAT, format: "semifinal", placementMode: "pairs" })
    expect(r).toMatchObject({ success: true, clearedSlotSchedules: 0 })
    expect(r.warning).toBeUndefined()
  })

  it("si falla el borrado por otra causa, guarda el formato y avisa", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined)
    results["categories.select"] = { data: { playoff_format: "final" } }
    results["categories.update"] = { data: [{ id: CAT }] }
    results["playoff_slot_schedules.delete"] = { error: { code: "XX000", message: "boom" } }
    const r = await setCategoryPlayoffFormat({ categoryId: CAT, format: "semifinal", placementMode: "pairs" })
    expect(r.success).toBe(true)
    expect(r.warning).toMatch(/horarios de cruce/)
  })

  it("avisa si la categoría no existe", async () => {
    results["categories.update"] = { data: [] }
    const r = await setCategoryPlayoffFormat({ categoryId: CAT, format: "final", placementMode: "pairs" })
    expect(r.success).toBe(false)
  })
})

describe("upsertPlayoffSeries (placement)", () => {
  const base = {
    categoryId: CAT,
    phase: "placement" as const,
    homeTeamId: A,
    awayTeamId: B,
    scheduledDate: null,
    scheduledTime: null,
  }

  it("rechaza puestos inválidos antes de tocar la base", async () => {
    const r = await upsertPlayoffSeries({ ...base, placement: { fromPosition: 2, size: 2 } })
    expect(r.success).toBe(false)
    const r2 = await upsertPlayoffSeries({ ...base })
    expect(r2.success).toBe(false)
    expect(writes).toEqual([])
  })

  it("crea la ronda con round_number 110 + puesto y el nombre del grupo", async () => {
    results["teams.select"] = { data: [{ id: A }, { id: B }] }
    results["rounds.select"] = { data: [] }
    results["rounds.insert"] = { data: { id: "r1" } }
    results["series.insert"] = { data: { id: "s1" } }
    const r = await upsertPlayoffSeries({ ...base, placement: { fromPosition: 7, size: 3 } })
    expect(r).toEqual({ success: true, seriesId: "s1" })
    const round = writes.find((w) => w.table === "rounds" && w.op === "insert")
    expect(round?.payload).toMatchObject({ phase: "placement", round_number: 117, name: "7.º a 9.º puesto" })
  })

  it("si el check de fase rechaza 'placement', avisa de la migración 021", async () => {
    results["teams.select"] = { data: [{ id: A }, { id: B }] }
    results["rounds.select"] = { data: [] }
    results["rounds.insert"] = { error: { code: "23514", message: "rounds_phase_check" } }
    const r = await upsertPlayoffSeries({ ...base, placement: { fromPosition: 5, size: 2 } })
    expect(r).toEqual({ success: false, error: "Falta correr la migración 021 en Supabase antes de elegir el formato." })
  })

  it("si la ronda por puesto existe con otro nombre, lo actualiza antes de agregar la serie", async () => {
    results["teams.select"] = { data: [{ id: A }, { id: B }] }
    results["rounds.select"] = { data: [{ id: "r1", name: "5.º y 6.º puesto" }] }
    results["series.insert"] = { data: { id: "s1" } }
    const r = await upsertPlayoffSeries({ ...base, placement: { fromPosition: 5, size: 3 } })
    expect(r).toEqual({ success: true, seriesId: "s1" })
    const rename = writes.find((w) => w.table === "rounds" && w.op === "update")
    expect(rename).toMatchObject({ payload: { name: "5.º a 7.º puesto" }, filters: [["id", "r1"]] })
  })

  it("si la ronda ya tiene el nombre del grupo, no la toca", async () => {
    results["teams.select"] = { data: [{ id: A }, { id: B }] }
    results["rounds.select"] = { data: [{ id: "r1", name: "5.º y 6.º puesto" }] }
    results["series.insert"] = { data: { id: "s1" } }
    await upsertPlayoffSeries({ ...base, placement: { fromPosition: 5, size: 2 } })
    expect(writes.some((w) => w.table === "rounds" && w.op === "update")).toBe(false)
  })
})

describe("upsertPlayoffSeries (carrera al crear la ronda)", () => {
  const sf = {
    categoryId: CAT,
    phase: "semifinal" as const,
    homeTeamId: A,
    awayTeamId: B,
    scheduledDate: null,
    scheduledTime: null,
  }

  it("si el insert de la ronda choca (23505), vuelve a buscarla y sigue", async () => {
    results["teams.select"] = { data: [{ id: A }, { id: B }] }
    results["rounds.select"] = [{ data: [] }, { data: [{ id: "r9", name: "Semifinal" }] }]
    results["rounds.insert"] = { error: { code: "23505", message: "duplicate key" } }
    results["series.insert"] = { data: { id: "s1" } }
    expect(await upsertPlayoffSeries(sf)).toEqual({ success: true, seriesId: "s1" })
    const seriesWrite = writes.find((w) => w.table === "series" && w.op === "insert")
    expect(seriesWrite?.payload).toMatchObject({ round_id: "r9" })
  })

  it("si tras el 23505 la ronda sigue sin aparecer, devuelve el error", async () => {
    results["teams.select"] = { data: [{ id: A }, { id: B }] }
    results["rounds.select"] = { data: [] }
    results["rounds.insert"] = { error: { code: "23505", message: "duplicate key" } }
    const r = await upsertPlayoffSeries(sf)
    expect(r.success).toBe(false)
    expect(writes.some((w) => w.table === "series")).toBe(false)
  })
})

describe("upsertPlayoffSeries (fase inválida)", () => {
  it("rechaza una fase desconocida o ausente con un mensaje legible y sin escribir", async () => {
    const base = { categoryId: CAT, homeTeamId: A, awayTeamId: B, scheduledDate: null, scheduledTime: null }
    for (const phase of ["quarterfinal", "regular", "", undefined, 3]) {
      const r = await upsertPlayoffSeries({ ...base, phase: phase as any })
      expect(r).toEqual({ success: false, error: "La fase del partido no es válida." })
    }
    expect(writes).toEqual([])
  })

  it("un error inesperado no devuelve el texto crudo de la excepción", async () => {
    results["teams.select"] = { data: [{ id: A }, { id: B }] }
    results["rounds.select"] = { data: [{ id: "r1" }] }
    results["series.insert"] = { data: null, error: null }
    vi.spyOn(console, "error").mockImplementation(() => undefined)
    const r = await upsertPlayoffSeries({
      categoryId: CAT, phase: "semifinal", homeTeamId: A, awayTeamId: B, scheduledDate: null, scheduledTime: null,
    })
    expect(r.success).toBe(false)
    expect(r.error).not.toMatch(/TypeError|undefined/)
  })
})

describe("upsertPlayoffSeries (una sola final y un solo 3.er puesto)", () => {
  const make = (phase: "final" | "third_place", away = B) => ({
    categoryId: CAT,
    phase,
    homeTeamId: A,
    awayTeamId: away,
    scheduledDate: null,
    scheduledTime: null,
  })

  beforeEach(() => {
    results["teams.select"] = { data: [{ id: A }, { id: B }] }
    results["categories.select"] = { data: { id: CAT, playoff_format: "final" } }
    results["rounds.select"] = { data: [{ id: "r1" }] }
  })

  it("rechaza crear otra final con otro par de equipos", async () => {
    results["series.select"] = { data: [{ id: "x", home_team_id: A, away_team_id: C }] }
    const r = await upsertPlayoffSeries(make("final"))
    expect(r).toEqual({ success: false, error: "Ya hay una final cargada en esta categoría." })
    expect(writes.some((w) => w.table === "series")).toBe(false)
  })

  it("rechaza crear otro 3.er puesto con otro par de equipos", async () => {
    results["series.select"] = { data: [{ id: "x", home_team_id: A, away_team_id: C }] }
    const r = await upsertPlayoffSeries(make("third_place"))
    expect(r).toEqual({ success: false, error: "Ya hay un 3.er puesto cargado en esta categoría." })
  })

  it("con el mismo par (en cualquier orden) reprograma la serie existente en vez de rechazar", async () => {
    results["series.select"] = { data: [{ id: "x", home_team_id: B, away_team_id: A }] }
    const r = await upsertPlayoffSeries(make("final"))
    expect(r).toEqual({ success: true, seriesId: "x" })
    expect(writes.find((w) => w.table === "series")).toMatchObject({ op: "update" })
  })

  it("vale también con el formato histórico, donde ya están las semifinales jugadas", async () => {
    results["categories.select"] = { data: { id: CAT, playoff_format: null } }
    results["series.select"] = {
      data: [
        { id: "x", home_team_id: A, away_team_id: C, status: "completed", winner_team_id: A },
        { id: "y", home_team_id: B, away_team_id: C, status: "completed", winner_team_id: B },
      ],
    }
    // El mock devuelve las mismas filas para toda lectura de `series`: las
    // semis cuadran con A vs B, y las "finales" cargadas son otro par.
    const r = await upsertPlayoffSeries(make("final"))
    expect(r).toEqual({ success: false, error: "Ya hay una final cargada en esta categoría." })
  })
})

describe("upsertPlayoffSeries (final directa)", () => {
  const final = {
    categoryId: CAT,
    phase: "final" as const,
    homeTeamId: A,
    awayTeamId: B,
    scheduledDate: null,
    scheduledTime: null,
  }

  it("con formato 'final' crea la final sin semifinales jugadas", async () => {
    results["teams.select"] = { data: [{ id: A }, { id: B }] }
    results["categories.select"] = { data: { id: CAT, playoff_format: "final" } }
    results["rounds.select"] = { data: [{ id: "r1" }] }
    results["series.select"] = { data: [] }
    results["series.insert"] = { data: { id: "s1" } }
    expect(await upsertPlayoffSeries(final)).toEqual({ success: true, seriesId: "s1" })
  })

  it("sin formato 'final' sigue exigiendo las semifinales", async () => {
    results["teams.select"] = { data: [{ id: A }, { id: B }] }
    results["categories.select"] = { data: { id: CAT, playoff_format: null } }
    results["series.select"] = { data: [] }
    const r = await upsertPlayoffSeries(final)
    expect(r.success).toBe(false)
    expect(r.error).toMatch(/semifinales/)
  })
})
