import { beforeEach, describe, expect, it, vi } from "vitest"
import { MIGRATION_034_MESSAGE } from "@/lib/circuito/pendingMigrations"
import { writableClient, type Db, type Row } from "./writableDb"

const revalidatePath = vi.hoisted(() => vi.fn())
const state = vi.hoisted(() => ({ db: {} as Record<string, Record<string, unknown>[]>, admin: true, noColumn: false, fail: "" }))

// Además de la base en memoria: sin la columna venue_id (migración 034) o con un partido que no se puede guardar.
function client() {
  const base = writableClient(state.db)
  return {
    from: (name: string) => {
      const q = base.from(name)
      const update = q.update
      q.update = (values, options) => {
        const missing = state.noColumn && "venue_id" in (values as Row)
        const next = update(values, options)
        const eq = next.eq
        next.eq = (key, value) => {
          const filtered = eq(key, value)
          const error = missing ? { code: "PGRST204" } : value === state.fail ? { code: "XX000" } : null
          if (error) filtered.then = (resolve) => Promise.resolve({ data: null, error, count: null }).then(resolve)
          return filtered
        }
        return next
      }
      return q
    },
  }
}

vi.mock("next/cache", () => ({ revalidatePath, unstable_cache: (f: unknown) => f }))
vi.mock("next/navigation", () => ({ redirect: () => {} }))
vi.mock("@/lib/auth/requireAdmin", () => ({ isRequestFromAdmin: async () => state.admin }))
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({}) }))
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => client() }))
vi.mock("@/lib/supabase/public", () => ({ createPublicClient: () => client() }))

import { saveCircuitoSchedulesAction } from "@/app/actions/circuito"
import { updateMmMatchSchedule } from "@/app/actions/mid-master"
import { getVenueCounts, getVenues } from "../venues"

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`
const match = (n: number, over: Row = {}): Row => ({
  id: id(n), category_id: "c1", bracket: "main", round_number: 1, position: n, zone: null,
  participant_a_id: "a", participant_b_id: "b", winner_id: null, score: null, is_walkover: false,
  status: "pending", scheduled_date: null, scheduled_time: null, venue_id: null, ...over,
})
const VENUES: Row[] = [
  { id: "parque-tenis", name: "Parque Tenis", address: "x", map_url: "https://x" },
  { id: "ducilo", name: "Ducilo", address: "Calle 151 esquina 5, Berazategui", map_url: "https://y" },
]
const input = (n: number, over = {}) => ({ matchId: id(n), date: "2027-02-05", time: "18:00", venueId: "ducilo", ...over })
const save = (...inputs: ReturnType<typeof input>[]) => saveCircuitoSchedulesAction(inputs, "febrero-2027", "damas")
const row = (n: number) => state.db.circuito_matches.find((m) => m.id === id(n))!

beforeEach(() => {
  const db: Db = {
    circuito_venues: VENUES.map((v) => ({ ...v })),
    circuito_matches: [match(1), match(2, { winner_id: "a", score: "6-0 6-0", status: "played" })],
    mid_master_matches: [
      { id: id(5), category_id: "mm", winner_participant_id: null, score: null, status: "pending", participant_1_id: null, participant_2_id: null },
      { id: id(6), category_id: "mm", winner_participant_id: "p", score: "6-0 6-0", status: "played" },
    ],
  }
  Object.assign(state, { db, admin: true, noColumn: false, fail: "" })
})

describe("guardar día, hora y sede", () => {
  it("cambia solo eso: ni resultado, ni participantes, ni el estado de uno jugado", async () => {
    const before = structuredClone(state.db.circuito_matches)
    expect(await save(input(1), input(2, { venueId: "parque-tenis" }))).toEqual({ ok: true })
    const loaded = { scheduled_date: "2027-02-05", scheduled_time: "18:00" }
    expect(row(1)).toEqual({ ...before[0], ...loaded, venue_id: "ducilo", status: "scheduled" })
    expect(row(2)).toEqual({ ...before[1], ...loaded, venue_id: null })
  })

  it("se puede vaciar", async () => {
    await save(input(1))
    expect(await save(input(1, { date: null, time: null, venueId: "parque-tenis" }))).toEqual({ ok: true })
    expect(row(1)).toEqual(match(1))
  })

  it("sin la migración 034 guarda día y hora, y avisa si se elige otra sede", async () => {
    delete (state.db as Partial<Db>).circuito_venues
    state.noColumn = true
    delete row(1).venue_id
    expect(await save(input(1, { venueId: "parque-tenis" }))).toEqual({ ok: true })
    expect(row(1)).toMatchObject({ scheduled_date: "2027-02-05", status: "scheduled" })
    expect(row(1)).not.toHaveProperty("venue_id")
    expect(await save(input(1))).toEqual({ ok: false, error: MIGRATION_034_MESSAGE })
  })

  it("no guarda nada con un dato inválido, una sede que no existe o sin ser admin", async () => {
    const before = structuredClone(state.db)
    expect(await save(input(1), input(2, { date: "2027-02-30" }))).toMatchObject({ ok: false, error: expect.stringContaining("No se guardó nada") })
    expect(await save(input(1), input(2, { venueId: "otra" }))).toMatchObject({ ok: false, error: expect.stringContaining("no está en la lista") })
    state.admin = false
    expect(await save(input(1))).toEqual({ ok: false, error: "No autorizado." })
    expect(await updateMmMatchSchedule(input(5))).toEqual({ ok: false, error: "No autorizado." })
    expect(state.db).toEqual(before)
  })

  it("si falla uno, los demás quedan guardados y lo dice", async () => {
    state.fail = id(2)
    expect(await save(input(1), input(2))).toMatchObject({ ok: false, error: expect.stringContaining("Se guardaron 1 de 2") })
    expect(row(1).scheduled_date).toBe("2027-02-05")
    expect(await save(input(9))).toMatchObject({ ok: false }) // ya no existe
  })

  it("refresca las páginas públicas que lo muestran: landing y categoría del torneo, y los Master", async () => {
    revalidatePath.mockClear()
    await save(input(1))
    for (const path of ["/circuito-del-parque/torneos/febrero-2027", "/circuito-del-parque/torneos/febrero-2027/damas"])
      expect(revalidatePath).toHaveBeenCalledWith(path)
    await updateMmMatchSchedule(input(5))
    expect(revalidatePath).toHaveBeenCalledWith("/circuito-del-parque", "layout")
  })

  it("en los Master, también antes de saber quiénes juegan", async () => {
    expect(await updateMmMatchSchedule(input(5))).toEqual({ ok: true })
    expect(state.db.mid_master_matches[0]).toMatchObject({ scheduled_date: "2027-02-05", venue_id: "ducilo", status: "scheduled" })
    expect(await updateMmMatchSchedule(input(6))).toEqual({ ok: true })
    expect(state.db.mid_master_matches[1]).toMatchObject({ status: "played", score: "6-0 6-0", scheduled_time: "18:00" })
    expect(await updateMmMatchSchedule(input(5, { date: null }))).toMatchObject({ ok: false })
  })
})

describe("sedes", () => {
  it("lee la lista; sin la migración, solo la de siempre con el aviso", async () => {
    expect((await getVenues()).venues.map((v) => v.id)).toEqual(["parque-tenis", "ducilo"])
    delete (state.db as Partial<Db>).circuito_venues
    expect(await getVenues()).toMatchObject({ venues: [{ id: "parque-tenis" }], migrationMessage: MIGRATION_034_MESSAGE })
  })

  it("cuenta los partidos de todas las categorías, sin los pases libres", async () => {
    state.db.circuito_matches.push(
      match(3, { participant_b_id: null }),
      match(4, { category_id: "c2", venue_id: "ducilo", participant_a_id: null, participant_b_id: null, round_number: 2 }),
      match(7, { category_id: "otra edición" }),
    )
    const { venues } = await getVenues()
    expect((await getVenueCounts("monthly", ["c1", "c2"], venues)).map((c) => c.matches)).toEqual([2, 1])
    expect((await getVenueCounts("master", ["mm"], venues)).map((c) => c.matches)).toEqual([2, 0])
  })

  it("una lectura que falla no se cuenta como cero partidos", async () => {
    const { venues } = await getVenues()
    delete (state.db as Partial<Db>).circuito_matches
    await expect(getVenueCounts("monthly", ["c1"], venues)).rejects.toThrow()
  })
})
