/* eslint-disable @typescript-eslint/no-explicit-any -- base de datos simulada mínima, solo para este test */
import { describe, it, expect, vi, beforeEach } from "vitest"

type Row = Record<string, any>
const state = vi.hoisted(() => ({ tables: {} as Record<string, Row[]>, admin: true, migrated: true }))

// Doble de supabase. Sin la migración 025 cualquier mención de is_walkover
// devuelve el error de columna inexistente.
const client = vi.hoisted(() => () => ({
  from: (table: string) => {
    let payload: Row | null = null
    let columns = "*"
    let single = false
    const filters: Array<(r: Row) => boolean> = []
    const run = () => {
      if (!state.migrated) {
        if (payload && "is_walkover" in payload) return { data: null, error: { code: "PGRST204", message: "is_walkover" } }
        if (columns.includes("is_walkover")) return { data: null, error: { code: "42703", message: "is_walkover" } }
      }
      const matched = (state.tables[table] ?? []).filter((r) => filters.every((f) => f(r)))
      if (payload) matched.forEach((r) => Object.assign(r, payload))
      return { data: single ? (matched[0] ?? null) : matched.map((r) => ({ ...r })), error: null }
    }
    const api: any = {
      select: (c?: string) => ((columns = c ?? "*"), api),
      update: (p: Row) => ((payload = p), api),
      eq: (c: string, v: any) => (filters.push((r) => r[c] === v), api),
      is: (c: string, v: any) => (filters.push((r) => r[c] === v), api),
      order: () => api,
      maybeSingle: () => ((single = true), api),
      then: (res: any, rej: any) => Promise.resolve(run()).then(res, rej),
    }
    return api
  },
}))

vi.mock("next/cache", () => ({ revalidatePath: () => {} }))
vi.mock("@/lib/auth/requireAdmin", () => ({ isRequestFromAdmin: async () => state.admin }))
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: client }))
vi.mock("@/lib/supabase/public", () => ({ createPublicClient: client }))

import { clearMmMatchResult, updateMmMatchResult } from "../mid-master"
import { getMmCategoryAdminData, getMmCategoryForPublic } from "@/lib/data/mid-master"

const match = () => state.tables.mid_master_matches[0]

beforeEach(() => {
  state.admin = true
  state.migrated = true
  state.tables = {
    mid_master_categories: [{ id: "c", edition_id: "e", slug: "libre", name: "Libre", type: "single" }],
    mid_master_groups: [
      { id: "ga", category_id: "c", name: "A", display_order: 1 },
      { id: "gb", category_id: "c", name: "B", display_order: 2 },
    ],
    mid_master_participants: ["p1", "p2"].map((id) => ({ id, category_id: "c", name: id, group_name: "A" })),
    mid_master_matches: [
      {
        id: "m", category_id: "c", group_id: "ga", phase: "group", participant_1_id: "p1", participant_2_id: "p2",
        winner_participant_id: null, score: null, status: "pending",
      },
    ],
  }
})

describe("guardar un WO", () => {
  it.each([
    ["p1", "6-0 6-0"],
    ["p2", "0-6 0-6"],
  ])("gana %s: marcador %s, status played y la marca", async (winner, score) => {
    expect(await updateMmMatchResult("m", "", false, winner)).toEqual({ ok: true })
    expect(match()).toMatchObject({ score, winner_participant_id: winner, status: "played", is_walkover: true })
  })

  it("exige un ganador del partido y ser admin", async () => {
    expect(await updateMmMatchResult("m", "", false, "")).toMatchObject({ ok: false, error: /Elegí/ })
    expect(await updateMmMatchResult("m", "", false, "otro")).toMatchObject({ ok: false })
    state.admin = false
    expect(await updateMmMatchResult("m", "", false, "p1")).toEqual({ ok: false, error: "No autorizado." })
    expect(match().status).toBe("pending")
  })

  it("al desmarcarlo o borrar el resultado vuelve a false", async () => {
    await updateMmMatchResult("m", "", false, "p1")
    await updateMmMatchResult("m", "6-0 6-0", false)
    expect(match().is_walkover).toBe(false)
    await updateMmMatchResult("m", "", false, "p1")
    await clearMmMatchResult("m")
    expect(match()).toMatchObject({ is_walkover: false, status: "pending", score: null })
  })
})

describe("propagación de semifinales a la final", () => {
  const ko = (id: string, phase: string, p1: string | null, p2: string | null, winner: string | null, score: string | null) => ({
    id, category_id: "c", group_id: null, phase, participant_1_id: p1, participant_2_id: p2,
    winner_participant_id: winner, score, status: winner ? "played" : "pending",
  })
  const final = () => state.tables.mid_master_matches.find((m) => m.id === "f")!
  const setup = (finalRow: Row) => {
    state.tables.mid_master_matches = [
      ko("sf1", "semifinal", "p1", "p4", "p1", "6-0 6-0"),
      ko("sf2", "semifinal", "p2", "p3", "p2", "6-4 6-4"),
      finalRow,
    ]
  }

  it.each([
    ["en orden inverso al de las semis", ko("f", "final", "p2", "p1", "p2", "6-1 3-6 7-2")],
    ["con otros participantes", ko("f", "final", "p4", "p2", "p4", "6-0 6-0")],
  ])("no toca una final jugada %s al marcar o desmarcar WO", async (_, row) => {
    setup(row)
    const before = { ...row }
    expect(await updateMmMatchResult("sf1", "", false, "p1")).toEqual({ ok: true })
    expect(final()).toEqual(before)
    expect(await updateMmMatchResult("sf1", "6-0 6-0", false)).toEqual({ ok: true })
    expect(final()).toEqual(before)
  })

  it("no reordena una final pendiente que ya tiene a los dos finalistas", async () => {
    setup(ko("f", "final", "p2", "p1", null, null))
    await updateMmMatchResult("sf1", "", false, "p1")
    expect(final()).toMatchObject({ participant_1_id: "p2", participant_2_id: "p1" })
  })

  it("completa una final pendiente y la actualiza si cambia un finalista", async () => {
    setup(ko("f", "final", null, null, null, null))
    await updateMmMatchResult("sf1", "", false, "p1")
    expect(final()).toMatchObject({ participant_1_id: "p1", participant_2_id: "p2" })
    await updateMmMatchResult("sf1", "", false, "p4")
    expect(final()).toMatchObject({ participant_1_id: "p4", participant_2_id: "p2" })
  })

  it("no pisa una final pendiente armada a mano si el ganador de la semi no cambia", async () => {
    setup(ko("f", "final", "p4", "p2", null, null))
    expect(await updateMmMatchResult("sf1", "", false, "p1")).toEqual({ ok: true })
    expect(await updateMmMatchResult("sf1", "6-2 6-2", false)).toEqual({ ok: true })
    expect(final()).toMatchObject({ participant_1_id: "p4", participant_2_id: "p2" })
  })

  it("rechaza cambiar el ganador de una semi si la final ya se jugó con el otro", async () => {
    setup(ko("f", "final", "p1", "p2", "p1", "6-4 6-4"))
    const sf1 = () => state.tables.mid_master_matches.find((m) => m.id === "sf1")!
    expect(await updateMmMatchResult("sf1", "", false, "p4")).toMatchObject({ ok: false, error: /final ya está jugada/ })
    expect(await updateMmMatchResult("sf1", "0-6 0-6", false)).toMatchObject({ ok: false, error: /final ya está jugada/ })
    expect(sf1()).toMatchObject({ winner_participant_id: "p1", score: "6-0 6-0" })
    expect(final()).toMatchObject({ participant_1_id: "p1", participant_2_id: "p2", winner_participant_id: "p1" })
  })
})

describe("sin la migración 025", () => {
  beforeEach(() => {
    state.migrated = false
  })

  it("un resultado normal se guarda y se borra", async () => {
    expect(await updateMmMatchResult("m", "6-4 6-2", false)).toEqual({ ok: true })
    expect(match()).toMatchObject({ score: "6-4 6-2", winner_participant_id: "p1", status: "played" })
    expect(await clearMmMatchResult("m")).toEqual({ ok: true })
    expect(match()).toMatchObject({ score: null, status: "pending" })
    expect("is_walkover" in match()).toBe(false)
  })

  it("un WO no se guarda y avisa", async () => {
    expect(await updateMmMatchResult("m", "", false, "p1")).toEqual({ ok: false, error: expect.stringContaining("migración 025") })
    expect(match().status).toBe("pending")
  })

  it("las lecturas públicas y del panel no fallan", async () => {
    const publica = await getMmCategoryForPublic({ id: "e", year: 2026 }, "libre")
    expect(publica?.zones[0].matches[0]).toMatchObject({ id: "m", isWalkover: false })
    const panel = await getMmCategoryAdminData({ id: "e", year: 2026 }, "libre")
    expect(panel?.groupA.matches).toHaveLength(1)
  })
})
