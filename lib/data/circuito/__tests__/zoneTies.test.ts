import { beforeEach, describe, expect, it, vi } from "vitest"
import { MIGRATION_033_MESSAGE } from "@/lib/circuito/pendingMigrations"
import { writableClient, type Db } from "./writableDb"

const state = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, unknown>[]>, error: null as { code: string } | null }))
const from = (table: string) => {
  const query = writableClient(state.tables as Db).from(table)
  if (state.error) query.then = (resolve) => Promise.resolve({ data: null, error: state.error, count: null }).then(resolve)
  return query
}
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from }) }))
vi.mock("@/lib/supabase/public", () => ({ createPublicClient: () => ({ from }) }))

import { clearTieChoices, isTieMigrationMissing, mayHaveTies, readTieChoices, saveTieChoice } from "../zoneTies"

const CHOICE = { tiedIds: ["a", "b", "c"], pickedIds: ["b"] }

beforeEach(() => {
  state.tables = { circuito_zone_tie_choices: [] }
  state.error = null
  vi.spyOn(console, "error").mockImplementation(() => {})
})

describe("empates de zona guardados", () => {
  it("se leen por categoría, sin mezclar torneos mensuales y Master", async () => {
    await saveTieChoice("category_id", "x", "A", CHOICE)
    await saveTieChoice("master_category_id", "y", "B", CHOICE)
    const monthly = await readTieChoices("category_id", ["x", "y"])
    expect(monthly("x")).toEqual([CHOICE])
    expect(monthly("y")).toEqual([])
    expect((await readTieChoices("master_category_id", ["y"]))("y")).toEqual([CHOICE])
  })

  it("una sola elección por zona; al deshacer el sorteo se borran las de esa categoría", async () => {
    await saveTieChoice("master_category_id", "y", "A", CHOICE)
    await saveTieChoice("master_category_id", "y", "A", { ...CHOICE, pickedIds: ["c"] })
    await saveTieChoice("master_category_id", "z", "A", CHOICE)
    expect((await readTieChoices("master_category_id", ["y"]))("y")).toEqual([{ ...CHOICE, pickedIds: ["c"] }])
    await clearTieChoices("master_category_id", "y")
    expect(state.tables.circuito_zone_tie_choices).toHaveLength(1)
  })

  it("sin la migración 033: se lee como sin elecciones, guardar avisa y borrar no molesta", async () => {
    state.tables = {}
    expect(await isTieMigrationMissing()).toBe(true)
    expect((await readTieChoices("category_id", ["x"]))("x")).toEqual([])
    await expect(saveTieChoice("category_id", "x", "A", CHOICE)).rejects.toThrow(MIGRATION_033_MESSAGE)
    await expect(clearTieChoices("category_id", "x")).resolves.toBeUndefined()
  })

  it("cualquier otra falla al leer se lanza: no es «sin empate»", async () => {
    state.error = { code: "08006" }
    await expect(readTieChoices("category_id", ["x"])).rejects.toThrow("08006")
    await expect(saveTieChoice("category_id", "x", "A", CHOICE)).rejects.toThrow("No se pudo guardar")
    await expect(clearTieChoices("category_id", "x")).rejects.toThrow("08006")
    expect(await isTieMigrationMissing()).toBe(false)
  })

  it("solo las categorías por zonas desde 2027 consultan la tabla", () => {
    expect([4, 5, 6, 7].map((n) => mayHaveTies(2027, n))).toEqual([true, true, true, true])
    expect([8, 16, null].map((n) => mayHaveTies(2027, n))).toEqual([false, false, false])
    expect(mayHaveTies(2026, 6)).toBe(false)
  })
})
