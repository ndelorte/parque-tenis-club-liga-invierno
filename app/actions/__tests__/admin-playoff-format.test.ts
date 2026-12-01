/* eslint-disable @typescript-eslint/no-explicit-any -- cliente simulado mínimo */
import { beforeEach, describe, expect, it, vi } from "vitest"

const isAdmin = vi.fn()
vi.mock("@/lib/auth/admin", () => ({ isAdminUser: () => isAdmin() }))
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: {} } }) } }),
}))
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }))

type Result = { data?: any; error?: { code?: string; message?: string } | null }
let results: Record<string, Result> = {}
const writes: Array<{ table: string; op: string; payload: unknown; filters: Array<[string, unknown]> }> = []

function builder(table: string) {
  const filters: Array<[string, unknown]> = []
  let op = "select"
  const q: any = {
    select: () => q,
    update: (payload: unknown) => ((op = "update"), writes.push({ table, op, payload, filters }), q),
    insert: (payload: unknown) => ((op = "insert"), writes.push({ table, op, payload, filters }), q),
    eq: (col: string, val: unknown) => (filters.push([col, val]), q),
    in: () => q,
    or: () => q,
    order: () => q,
    limit: () => q,
    single: () => q,
    maybeSingle: () => q,
    then: (resolve: (v: unknown) => void) => {
      const r = results[`${table}.${op}`] ?? { data: [], error: null }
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

beforeEach(() => {
  isAdmin.mockReturnValue(true)
  results = {}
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

  it("guarda formato y modo; null = automático", async () => {
    results["categories.update"] = { data: [{ id: CAT }] }
    const r = await setCategoryPlayoffFormat({ categoryId: CAT, format: null, placementMode: "triangular" })
    expect(r).toEqual({ success: true })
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
