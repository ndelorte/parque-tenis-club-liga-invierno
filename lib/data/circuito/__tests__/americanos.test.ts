import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { createMemoryClient } from "@/lib/fixtures/memoryClient"
import { writableClient, type Db } from "./writableDb"

// Americanos (migración 035) sobre tablas en memoria. Lo que ve el sitio se lee con el
// cliente público, de solo lectura; el panel escribe con el de servicio.

const state = vi.hoisted(() => ({ db: {} as Record<string, Record<string, unknown>[]>, fail: "", failWrite: "", code: "" }))
// Un solo cliente por base: los ids que inventa no se repiten.
const clients = new WeakMap<object, ReturnType<typeof writableClient>>()
const adminClient = () => clients.get(state.db) ?? clients.set(state.db, writableClient(state.db)).get(state.db)!
const failed = () => ({ data: null, error: { code: state.code, message: "falla con Lapacho Ciro" }, count: null })
vi.mock("@/lib/supabase/public", () => ({
  createPublicClient: () => ({
    from(table: string) {
      const query = createMemoryClient(structuredClone(state.db)).from(table)
      if (table === state.fail) query.then = (ok) => Promise.resolve(failed()).then(ok)
      return query
    },
  }),
}))
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from(table: string) {
      const query = adminClient().from(table)
      for (const op of ["insert", "upsert", "delete"] as const) {
        const write = query[op] as (...args: unknown[]) => typeof query
        query[op] = ((...args: unknown[]) => {
          write(...args)
          if (state.failWrite === `${op} ${table}`) query.then = (ok) => Promise.resolve(failed()).then(ok)
          return query
        }) as never
      }
      return query
    },
  }),
}))

import {
  createAmericano,
  getAmericanoCategorySlugs,
  getCategoryAmericanos,
  saveAmericanoResults,
  setAmericanoCategories,
  setAmericanoPublished,
  setAmericanoRegistrationClosesOn,
  setAmericanoRegistrationOpen,
} from "../americanos"

const SEGUNDA = "caballeros-segunda-single"
const DOBLES = "caballeros-segunda-dobles"
const PEOPLE = ["ana", "bea", "caro", "dana"]
const table = (name: string) => state.db[`circuito_americano${name}`]
const categoryId = (slug: string) => table("_categories").find((c) => c.category_slug === slug)!.id as string
const saved = () => table("_results").map((r) => [r.player_id, r.step])
const single = (steps: Record<string, "champion" | "runner_up" | "participant">) =>
  Object.entries(steps).map(([id, step]) => ({ step, playerIds: [id] }))

// Un americano con sus categorías, listo para cargar.
async function given(date: string, kind: "single" | "doble", ...slugs: string[]): Promise<string> {
  const created = await createAmericano({ date, kind })
  if (!created.ok) throw new Error(created.error)
  // La base completa las columnas con default.
  Object.assign(table("s").find((a) => a.id === created.id)!, { status: "upcoming", registration_open: false })
  expect(await setAmericanoCategories(created.id, slugs)).toEqual({ ok: true })
  return created.id
}

let logged: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  Object.assign(state, { fail: "", failWrite: "", code: "57014" })
  state.db = {
    players: PEOPLE.map((id) => ({ id, display_name: id.toUpperCase() })),
    circuito_americanos: [],
    circuito_americano_categories: [],
    circuito_americano_results: [],
  } satisfies Db
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-03-26T12:00:00-03:00") })
  logged = vi.spyOn(console, "error").mockImplementation(() => {})
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe("de la carga al Ranking", () => {
  it("suma recién al publicar, y deja de sumar si se vuelve atrás", async () => {
    const id = await given("2027-03-26", "single", SEGUNDA)
    expect(await saveAmericanoResults(categoryId(SEGUNDA), single({ ana: "champion", bea: "runner_up" }))).toEqual({ ok: true })
    const read = () => getCategoryAmericanos(SEGUNDA, 2026, 2028)
    expect(await read()).toEqual([])
    expect(await getAmericanoCategorySlugs(2027, 2027)).toEqual([])

    expect(await setAmericanoPublished(id, true)).toEqual({ ok: true })
    expect(await read()).toEqual([
      {
        americanoId: id,
        date: "2027-03-26",
        kind: "single",
        results: [
          { playerId: "ana", playerName: "ANA", step: "champion" },
          { playerId: "bea", playerName: "BEA", step: "runner_up" },
        ],
      },
    ])
    expect(await getAmericanoCategorySlugs(2027, 2027)).toEqual([SEGUNDA])
    expect(await getCategoryAmericanos("caballeros-tercera-single", 2026, 2028)).toEqual([])
    expect(await getCategoryAmericanos(SEGUNDA, 2028, 2030)).toEqual([])

    await setAmericanoPublished(id, false)
    expect(await read()).toEqual([])
  })

  it("el Aniversario no suma, ni aunque alguien le cargue resultados por SQL", async () => {
    const created = await createAmericano({ date: "2027-10-03", kind: "aniversario" })
    expect(table("s")[0]).toMatchObject({ kind: "aniversario", awards_points: false })
    Object.assign(table("s")[0], { status: "finished" })
    table("_categories").push({ id: "c", americano_id: created.ok && created.id, category_slug: SEGUNDA })
    table("_results").push({ id: "r", category_id: "c", player_id: "ana", step: "champion" })
    expect(await getCategoryAmericanos(SEGUNDA, 2026, 2028)).toEqual([])
    expect(await getAmericanoCategorySlugs(2026, 2028)).toEqual([])
  })

  it.each(["circuito_americanos", "circuito_americano_results"])("si falla la lectura de %s lanza", async (name) => {
    const id = await given("2027-03-26", "single", SEGUNDA)
    await saveAmericanoResults(categoryId(SEGUNDA), single({ ana: "champion" }))
    await setAmericanoPublished(id, true)
    state.fail = name
    await expect(getCategoryAmericanos(SEGUNDA, 2026, 2028)).rejects.toThrow("americanos")
    await expect(getAmericanoCategorySlugs(2026, 2028)).rejects.toThrow("americanos")
  })
})

describe("sin la migración 035", () => {
  it("las lecturas dan vacío y todo lo que guarda lo avisa", async () => {
    state.db = { players: [] }
    Object.assign(state, { fail: "circuito_americanos", code: "PGRST205" })
    expect(await getCategoryAmericanos(SEGUNDA, 2026, 2028)).toEqual([])
    expect(await getAmericanoCategorySlugs(2026, 2028)).toEqual([])
    const results = await Promise.all([
      createAmericano({ date: "2027-03-26", kind: "single" }),
      setAmericanoCategories("x", [SEGUNDA]),
      saveAmericanoResults("x", []),
      setAmericanoPublished("x", true),
      setAmericanoPublished("x", false),
      setAmericanoRegistrationOpen("x", true),
      setAmericanoRegistrationClosesOn("x", null),
    ])
    for (const result of results) expect(result).toEqual({ ok: false, error: expect.stringContaining("migración 035") })
  })
})

describe("crear y categorías", () => {
  it("solo fechas reales desde 2027, y no dos de la misma modalidad el mismo día", async () => {
    for (const date of ["2026-12-31", "2027-02-30", "24/3/2027"])
      expect(await createAmericano({ date, kind: "doble" })).toMatchObject({ ok: false })
    Object.assign(state, { failWrite: "insert circuito_americanos", code: "23505" })
    expect(await createAmericano({ date: "2027-03-24", kind: "doble" })).toEqual({ ok: false, error: expect.stringContaining("Ya hay") })
  })

  it("cambiar la lista conserva las que siguen, con su id", async () => {
    const id = await given("2027-03-24", "doble", DOBLES, "damas-segunda-dobles")
    const before = categoryId(DOBLES)
    expect(await setAmericanoCategories(id, ["caballeros-primera-dobles", DOBLES, DOBLES])).toEqual({ ok: true })
    expect(table("_categories").map((c) => c.category_slug).sort()).toEqual(["caballeros-primera-dobles", DOBLES])
    expect(categoryId(DOBLES)).toBe(before)
  })

  it("no acepta una de otra modalidad ni una que no es del Circuito", async () => {
    const id = await given("2027-03-24", "doble", DOBLES)
    for (const slug of [SEGUNDA, "mixto-primera-dobles", "inventada"])
      expect(await setAmericanoCategories(id, [DOBLES, slug])).toMatchObject({ ok: false })
    expect(table("_categories")).toHaveLength(1)
    expect(await setAmericanoCategories("otro", [DOBLES])).toEqual({ ok: false, error: "No se encontró el americano." })
  })

  it("si la que se quita tiene resultados o inscripciones, lo dice y no cambia nada", async () => {
    const id = await given("2027-03-24", "doble", DOBLES)
    Object.assign(state, { failWrite: "delete circuito_americano_categories", code: "23503" })
    expect(await setAmericanoCategories(id, ["caballeros-primera-dobles"])).toEqual({
      ok: false,
      error: expect.stringContaining("resultados o inscripciones"),
    })
    expect(table("_categories").map((c) => c.category_slug)).toEqual([DOBLES])
  })
})

describe("guardar resultados", () => {
  it("en dobles, una fila por jugador con los mismos puntos y la pareja vinculada en orden", async () => {
    await given("2027-03-24", "doble", DOBLES)
    await saveAmericanoResults(categoryId(DOBLES), [
      { step: "champion", playerIds: ["bea", "ana"] },
      { step: "participant", playerIds: ["caro", "dana"] },
    ])
    expect(table("_results").map((r) => [r.player_id, r.step, r.pair_order])).toEqual([
      ["bea", "champion", 1], ["ana", "champion", 2], ["caro", "participant", 1], ["dana", "participant", 2],
    ])
    const pairs = table("_results").map((r) => r.pair_id)
    expect(pairs[0]).toBeTruthy()
    expect([pairs[1], pairs[3]]).toEqual([pairs[0], pairs[2]])
    expect(pairs[0]).not.toBe(pairs[2])
  })

  it("guardar de nuevo reemplaza la lista: corrige, agrega y saca", async () => {
    await given("2027-03-26", "single", SEGUNDA)
    const id = categoryId(SEGUNDA)
    await saveAmericanoResults(id, single({ ana: "champion", bea: "runner_up" }))
    await saveAmericanoResults(id, single({ ana: "runner_up", caro: "champion" }))
    expect(saved()).toEqual([["ana", "runner_up"], ["caro", "champion"]])
    expect(await saveAmericanoResults(id, [])).toEqual({ ok: true })
    expect(saved()).toEqual([])
  })

  it("con un jugador repetido no guarda nada", async () => {
    await given("2027-03-26", "single", SEGUNDA)
    const result = await saveAmericanoResults(categoryId(SEGUNDA), [...single({ ana: "champion" }), ...single({ ana: "participant" })])
    expect(result).toEqual({ ok: false, error: expect.stringContaining("dos veces") })
    expect(saved()).toEqual([])
  })

  it("si falla al guardar no se pierde lo que había, y el registro no nombra a nadie", async () => {
    await given("2027-03-26", "single", SEGUNDA)
    await saveAmericanoResults(categoryId(SEGUNDA), single({ ana: "champion" }))
    state.failWrite = "upsert circuito_americano_results"
    expect(await saveAmericanoResults(categoryId(SEGUNDA), single({ bea: "champion" }))).toMatchObject({ ok: false })
    expect(saved()).toEqual([["ana", "champion"]])
    expect(JSON.stringify(logged.mock.calls)).not.toContain("Lapacho")
  })
})

describe("publicar e inscripción", () => {
  it("no se publica antes de su fecha ni con una categoría sin resultados", async () => {
    const id = await given("2027-03-27", "single", SEGUNDA, "damas-segunda-single")
    await saveAmericanoResults(categoryId(SEGUNDA), single({ ana: "champion" }))
    // 26/3 a las 23:30 en Argentina: en UTC ya es 27.
    vi.setSystemTime(new Date("2027-03-27T02:30:00Z"))
    expect(await setAmericanoPublished(id, true)).toEqual({ ok: false, error: expect.stringContaining("Todavía no se jugó") })
    vi.setSystemTime(new Date("2027-03-27T03:00:00Z"))
    expect(await setAmericanoPublished(id, true)).toEqual({ ok: false, error: expect.stringContaining("Faltan resultados") })
    expect(table("s")[0].status).toBe("upcoming")
    await saveAmericanoResults(categoryId("damas-segunda-single"), single({ bea: "champion" }))
    expect(await setAmericanoPublished(id, true)).toEqual({ ok: true })
  })

  it("ya publicado se pueden corregir los resultados, no borrarlos todos", async () => {
    const id = await given("2027-03-26", "single", SEGUNDA)
    await saveAmericanoResults(categoryId(SEGUNDA), single({ ana: "champion" }))
    await setAmericanoPublished(id, true)
    expect(await saveAmericanoResults(categoryId(SEGUNDA), [])).toMatchObject({ ok: false })
    expect(await saveAmericanoResults(categoryId(SEGUNDA), single({ bea: "champion" }))).toEqual({ ok: true })
    expect((await getCategoryAmericanos(SEGUNDA, 2027, 2027))[0].results).toEqual([{ playerId: "bea", playerName: "BEA", step: "champion" }])
  })

  it("abre, cierra y guarda la fecha de cierre", async () => {
    const id = await given("2027-06-20", "single")
    expect(await setAmericanoRegistrationOpen(id, true)).toEqual({ ok: true })
    expect(await setAmericanoRegistrationClosesOn(id, "2027-06-17")).toEqual({ ok: true })
    expect(table("s")[0]).toMatchObject({ registration_open: true, registration_closes_on: "2027-06-17" })
    await setAmericanoRegistrationOpen(id, false)
    expect(table("s")[0].registration_open).toBe(false)
    expect(await setAmericanoRegistrationOpen("otro", true)).toEqual({ ok: false, error: "No se encontró el americano." })
  })
})
