import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { MIGRATION_036_MESSAGE } from "@/lib/circuito/pendingMigrations"
import { createMemoryClient } from "@/lib/fixtures/memoryClient"
import { writableClient, type Db } from "./writableDb"

// Americanos (migración 035) sobre tablas en memoria. Lo que ve el sitio se lee con el
// cliente público, de solo lectura; el panel escribe con el de servicio.

const state = vi.hoisted(() => ({ db: {} as Record<string, Record<string, unknown>[]>, fail: "", failWrite: "", code: "", without037: false }))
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
      for (const op of ["insert", "upsert", "update", "delete"] as const) {
        const write = query[op] as (...args: unknown[]) => typeof query
        query[op] = ((...args: unknown[]) => {
          write(...args)
          // Sin la 037, guardar la columna da el mismo error que PostgREST.
          if (state.without037 && Object.hasOwn(args[0] ?? {}, "calendar_date"))
            query.then = (ok) => Promise.resolve({ data: null, error: { code: "PGRST204", message: "no column" }, count: null }).then(ok)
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
  getAmericanoForPanel,
  getAmericanosForPanel,
  getAmericanosForSeasonPage,
  getAmericanosOrNone,
  getCategoryAmericanos,
  getPublicAmericanoBySlug,
  getPublicAmericanoResults,
  getPublicAmericanos,
  saveAmericanoResults,
  setAmericanoCategories,
  setAmericanoDate,
  setAmericanoPublished,
  setAmericanoRegistrationClosesOn,
  setAmericanoRegistrationOpen,
  setAmericanoWinner,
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
async function given(date: string, kind: "single" | "doble" | "aniversario", ...slugs: string[]): Promise<string> {
  const created = await createAmericano({ date, kind })
  if (!created.ok) throw new Error(created.error)
  // La base completa las columnas con default.
  const row = table("s").find((a) => a.id === created.id)!
  Object.assign(row, { status: "upcoming", registration_open: false })
  if (!state.without037) row.calendar_date ??= null
  if (kind !== "aniversario") expect(await setAmericanoCategories(created.id, slugs)).toEqual({ ok: true })
  return created.id
}

let logged: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  Object.assign(state, { fail: "", failWrite: "", code: "57014", without037: false })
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
      setAmericanoDate("x", "2027-03-26"),
      setAmericanoWinner("x", "Los Lapachos"),
      saveAmericanoResults("x", []),
      setAmericanoPublished("x", true),
      setAmericanoPublished("x", false),
      setAmericanoRegistrationOpen("x", true),
      setAmericanoRegistrationClosesOn("x", null),
    ])
    for (const result of results) expect(result).toEqual({ ok: false, error: expect.stringContaining("migración 035") })
    expect(await getAmericanosForPanel()).toBeNull()
    expect(await getAmericanoForPanel("x")).toBeNull()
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

describe("lo que no cambia con el americano publicado o la inscripción abierta", () => {
  it("a uno publicado no se le agregan categorías, y no se toca ninguna", async () => {
    const id = await given("2027-03-26", "single", SEGUNDA)
    await saveAmericanoResults(categoryId(SEGUNDA), single({ ana: "champion" }))
    await setAmericanoPublished(id, true)
    expect(await setAmericanoCategories(id, ["damas-segunda-single"])).toEqual({
      ok: false,
      error: expect.stringContaining("no se le pueden agregar categorías"),
    })
    expect(table("_categories").map((c) => c.category_slug)).toEqual([SEGUNDA])
    expect(await setAmericanoCategories(id, [SEGUNDA])).toEqual({ ok: true })
  })

  it("con la inscripción abierta no se puede quedar sin categorías", async () => {
    const id = await given("2027-03-26", "single", SEGUNDA)
    await setAmericanoRegistrationOpen(id, true)
    expect(await setAmericanoCategories(id, [])).toEqual({ ok: false, error: expect.stringContaining("cerrala antes") })
    expect(table("_categories")).toHaveLength(1)
    await setAmericanoRegistrationOpen(id, false)
    expect(await setAmericanoCategories(id, [])).toEqual({ ok: true })
  })
})

describe("corregir la fecha", () => {
  it("solo sin publicar, con las mismas reglas que al crearlo", async () => {
    const id = await given("2027-03-24", "single", SEGUNDA)
    expect(await setAmericanoDate(id, "2027-03-25")).toEqual({ ok: true })
    expect(table("s")[0].date).toBe("2027-03-25")
    for (const date of ["2026-12-31", "2027-02-30", "25/3/2027"])
      expect(await setAmericanoDate(id, date)).toEqual({ ok: false, error: expect.stringContaining("desde 2027") })
    expect(await setAmericanoDate("otro", "2027-03-25")).toEqual({ ok: false, error: "No se encontró el americano." })

    await saveAmericanoResults(categoryId(SEGUNDA), single({ ana: "champion" }))
    await setAmericanoPublished(id, true)
    expect(await setAmericanoDate(id, "2027-03-20")).toEqual({ ok: false, error: expect.stringContaining("ya está publicado") })
    expect(table("s")[0].date).toBe("2027-03-25")
  })

  it("si ya hay otro de esa modalidad ese día, lo dice", async () => {
    const id = await given("2027-03-24", "single")
    Object.assign(state, { failWrite: "update circuito_americanos", code: "23505" })
    expect(await setAmericanoDate(id, "2027-03-26")).toEqual({ ok: false, error: expect.stringContaining("Ya hay un americano") })
  })
})

describe("fecha original en el calendario (migración 037)", () => {
  const row = (id: string) => table("s").find((a) => a.id === id)!
  const places = () => table("s").map((a) => [a.date, a.calendar_date])

  it("se guarda al crearlo en una fecha del calendario y no cambia al moverlo", async () => {
    const id = await given("2027-03-24", "doble")
    expect(row(id).calendar_date).toBe("2027-03-24")
    for (const date of ["2027-03-31", "2027-04-07", "2027-03-24"]) {
      expect(await setAmericanoDate(id, date)).toEqual({ ok: true })
      expect(places()).toEqual([[date, "2027-03-24"]])
    }
    const extra = await given("2027-03-24", "single") // ese día es un doble
    expect(row(extra).calendar_date).toBeNull()
    expect((await getAmericanosForPanel())!.map((a) => a.calendar_date)).toEqual(["2027-03-24", null])
    expect((await getPublicAmericanos()).map((a) => a.calendar_date)).toContain("2027-03-24")
  })

  it("a la fecha de otro del calendario sin crear no se mueve; creado y corrido ese, sí", async () => {
    const id = await given("2027-03-24", "doble")
    expect(await setAmericanoDate(id, "2027-05-25")).toEqual({ ok: false, error: expect.stringContaining("todavía sin crear") })
    expect(places()).toEqual([["2027-03-24", "2027-03-24"]])
    const other = await given("2027-05-25", "doble")
    expect(await setAmericanoDate(other, "2027-06-01")).toEqual({ ok: true })
    expect(await setAmericanoDate(id, "2027-05-25")).toEqual({ ok: true })
    expect(places()).toEqual([["2027-05-25", "2027-03-24"], ["2027-06-01", "2027-05-25"]])
  })

  it("si el lugar del calendario es de uno que se movió, se crea igual, sin fecha original", async () => {
    // La primera escritura choca con la restricción; la segunda va sin la columna.
    const base = adminClient()
    const inserted: object[] = []
    clients.set(state.db, {
      from(name: string) {
        const query = base.from(name)
        const insert = query.insert
        query.insert = (values) => {
          inserted.push(values)
          if (!("calendar_date" in values)) return insert(values)
          query.then = (ok) => Promise.resolve({ data: null, error: { code: "23505", message: "duplicate" }, count: null }).then(ok)
          return query
        }
        return query
      },
    })
    expect(await createAmericano({ date: "2027-03-24", kind: "doble" })).toMatchObject({ ok: true })
    expect(inserted).toHaveLength(2)
    expect(table("s")).toEqual([expect.not.objectContaining({ calendar_date: "2027-03-24" })])
  })

  it("sin la migración se crea, se mueve y se lista igual que antes", async () => {
    state.without037 = true
    const id = await given("2027-03-24", "doble", DOBLES)
    expect(await setAmericanoDate(id, "2027-05-25")).toEqual({ ok: true })
    expect(row(id)).toMatchObject({ date: "2027-05-25" })
    expect(row(id)).not.toHaveProperty("calendar_date")
    expect(await getAmericanosForPanel()).toHaveLength(1)
    expect((await getPublicAmericanos())[0].calendar_date).toBeUndefined()
    expect(logged).not.toHaveBeenCalled()
  })
})

describe("Aniversario", () => {
  it("no lleva inscripción, categorías ni resultados por jugador", async () => {
    const id = await given("2027-03-20", "aniversario")
    expect(await setAmericanoCategories(id, [SEGUNDA])).toEqual({ ok: false, error: expect.stringContaining("no lleva categorías") })
    expect(await setAmericanoRegistrationOpen(id, true)).toEqual({ ok: false, error: expect.stringContaining("no lleva inscripción") })
    expect(await setAmericanoRegistrationClosesOn(id, "2027-03-18")).toEqual({ ok: false, error: expect.stringContaining("no lleva inscripción") })
    // Ni aunque alguien le cargue una categoría por SQL.
    table("_categories").push({ id: "c", americano_id: id, category_slug: SEGUNDA })
    expect(await saveAmericanoResults("c", single({ ana: "champion" }))).toEqual({ ok: false, error: expect.stringContaining("equipo ganador") })
    expect(table("_results")).toEqual([])
    expect(table("s")[0]).toMatchObject({ registration_open: false })
  })

  it("el ganador se carga desde su día, se publica con o sin él y se corrige publicado", async () => {
    const id = await given("2027-03-27", "aniversario")
    expect(await setAmericanoWinner(id, "Los Lapachos")).toEqual({ ok: false, error: expect.stringContaining("Todavía no se jugó") })
    vi.setSystemTime(new Date("2027-03-27T12:00:00-03:00"))
    expect(await setAmericanoPublished(id, true)).toEqual({ ok: true })
    expect(await setAmericanoWinner(id, "  Los   Lapachos ")).toEqual({ ok: true })
    expect(table("s")[0].winner_team).toBe("Los Lapachos")
    expect(await setAmericanoWinner(id, "x".repeat(81))).toEqual({ ok: false, error: expect.stringContaining("hasta 80") })
    expect(await setAmericanoWinner(id, "  ")).toEqual({ ok: true })
    expect(table("s")[0].winner_team).toBeNull()
  })

  it("solo él tiene equipo ganador, y sin la migración 036 lo avisa", async () => {
    const other = await given("2027-03-26", "single", SEGUNDA)
    expect(await setAmericanoWinner(other, "Los Lapachos")).toEqual({ ok: false, error: expect.stringContaining("solo en el Aniversario") })
    const id = await given("2027-03-20", "aniversario")
    Object.assign(state, { failWrite: "update circuito_americanos", code: "PGRST204" })
    expect(await setAmericanoWinner(id, "Los Lapachos")).toEqual({ ok: false, error: MIGRATION_036_MESSAGE })
  })
})

describe("lo que lee el panel", () => {
  it("la lista con su estado, y uno con categorías y resultados en el orden de cada pareja", async () => {
    const id = await given("2027-03-24", "doble", DOBLES, "damas-segunda-dobles")
    await saveAmericanoResults(categoryId(DOBLES), [
      { step: "champion", playerIds: ["bea", "ana"] },
      { step: "participant", playerIds: ["caro", "dana"] },
    ])
    for (const r of table("_results")) r.players = { display_name: String(r.player_id).toUpperCase() }
    expect(await getAmericanosForPanel()).toEqual([expect.objectContaining({ id, date: "2027-03-24", kind: "doble", status: "upcoming" })])
    const detail = await getAmericanoForPanel(id)
    expect(detail).toMatchObject({ id, status: "upcoming", registrationOpen: false, winnerTeam: undefined })
    expect(detail!.categories.map((c) => [c.slug, c.results.map((r) => [r.step, ...r.players.map((p) => p.displayName)])])).toEqual([
      [DOBLES, [["champion", "BEA", "ANA"], ["participant", "CARO", "DANA"]]],
      ["damas-segunda-dobles", []],
    ])
    expect(await getAmericanoForPanel("otro")).toBeNull()
  })
})

describe("lo que lee la sección pública", () => {
  it("todos por fecha con sus categorías, y uno por su dirección", async () => {
    const single = await given("2027-03-26", "single", SEGUNDA)
    const doble = await given("2027-03-24", "doble", DOBLES)
    await setAmericanoRegistrationOpen(doble, true)
    const all = await getPublicAmericanos()
    expect(all.map((a) => [a.id, a.registration_open, a.categories.map((c) => c.slug)])).toEqual([
      [doble, true, [DOBLES]],
      [single, false, [SEGUNDA]],
    ])
    expect(await getPublicAmericanoBySlug("doble-24-marzo-2027")).toEqual(all[0])
    for (const slug of ["mixto-24-marzo-2027", "aniversario-3-octubre-2027", "no-existe"])
      expect(await getPublicAmericanoBySlug(slug)).toBeNull()
  })

  it("los resultados, solo de uno publicado", async () => {
    const id = await given("2027-03-24", "doble", DOBLES)
    await saveAmericanoResults(categoryId(DOBLES), [{ step: "champion", playerIds: ["bea", "ana"] }])
    const read = async () => getPublicAmericanoResults((await getPublicAmericanoBySlug("doble-24-marzo-2027"))!)
    expect(await read()).toEqual([])
    await setAmericanoPublished(id, true)
    expect(await read()).toEqual([{ categoryId: categoryId(DOBLES), step: "champion", players: ["BEA", "ANA"] }])
  })

  it("el equipo ganador no sale hasta que se publica, y sin la migración 036 no hay", async () => {
    const id = await given("2027-03-26", "aniversario")
    const row = table("s").find((a) => a.id === id)!
    row.winner_team = "Los Lapachos"
    expect(JSON.stringify(await getPublicAmericanos())).not.toContain("Lapachos")
    row.status = "finished"
    expect((await getPublicAmericanos())[0].winner_team).toBe("Los Lapachos")
    delete row.winner_team
    expect((await getPublicAmericanos())[0].winner_team).toBeNull()
  })

  it("sin la migración 035, ninguno; otra falla se lanza, salvo para las páginas de los torneos", async () => {
    Object.assign(state, { fail: "circuito_americanos", code: "PGRST205" })
    expect(await getPublicAmericanos()).toEqual([])
    expect(await getPublicAmericanoBySlug("doble-24-marzo-2027")).toBeNull()

    state.code = "57014"
    await expect(getPublicAmericanos()).rejects.toThrow("No se pudieron leer los americanos.")
    await expect(getPublicAmericanoBySlug("doble-24-marzo-2027")).rejects.toThrow("No se pudo leer el americano.")
    expect(await getAmericanosOrNone()).toEqual([])
    // La página de la temporada: la guardada no se pisa, y al compilar sale con el calendario.
    await expect(getAmericanosForSeasonPage()).rejects.toThrow("No se pudieron leer los americanos.")
    vi.stubEnv("NEXT_PHASE", "phase-production-build")
    expect(await getAmericanosForSeasonPage()).toEqual([])
    vi.unstubAllEnvs()
    expect(JSON.stringify(logged.mock.calls)).not.toContain("Lapacho")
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
  it("no se publica antes de su fecha ni sin ningún resultado", async () => {
    const id = await given("2027-03-27", "single", SEGUNDA, "damas-segunda-single")
    // 26/3 a las 23:30 en Argentina: en UTC ya es 27.
    vi.setSystemTime(new Date("2027-03-27T02:30:00Z"))
    expect(await setAmericanoPublished(id, true)).toEqual({ ok: false, error: expect.stringContaining("Todavía no se jugó") })
    vi.setSystemTime(new Date("2027-03-27T03:00:00Z"))
    expect(await setAmericanoPublished(id, true)).toEqual({ ok: false, error: expect.stringContaining("Faltan resultados") })
    expect(table("s")[0].status).toBe("upcoming")
    await saveAmericanoResults(categoryId(SEGUNDA), single({ ana: "champion" }))
    expect(await setAmericanoPublished(id, true)).toEqual({ ok: true })
  })

  it("una categoría que no se jugó y no se puede sacar no impide publicar: en ella no suma nadie", async () => {
    const DAMAS = "damas-segunda-single"
    const id = await given("2027-03-26", "single", SEGUNDA, DAMAS)
    await saveAmericanoResults(categoryId(SEGUNDA), single({ ana: "champion" }))
    // Tiene inscripciones: la base no deja borrarla.
    Object.assign(state, { failWrite: "delete circuito_americano_categories", code: "23503" })
    expect(await setAmericanoCategories(id, [SEGUNDA])).toMatchObject({ ok: false })
    expect(await setAmericanoPublished(id, true)).toEqual({ ok: true })
    expect(await getCategoryAmericanos(SEGUNDA, 2027, 2027)).toHaveLength(1)
    expect(await getCategoryAmericanos(DAMAS, 2027, 2027)).toEqual([])
    expect(await getAmericanoCategorySlugs(2027, 2027)).toEqual([SEGUNDA])
  })

  it("ya publicado se pueden corregir los resultados, no borrarlos todos", async () => {
    const id = await given("2027-03-26", "single", SEGUNDA)
    await saveAmericanoResults(categoryId(SEGUNDA), single({ ana: "champion" }))
    await setAmericanoPublished(id, true)
    expect(await saveAmericanoResults(categoryId(SEGUNDA), [])).toEqual({
      ok: false,
      error: "Este americano ya está publicado: para dejar una categoría sin resultados, primero volvé atrás la publicación.",
    })
    expect(await saveAmericanoResults(categoryId(SEGUNDA), single({ bea: "champion" }))).toEqual({ ok: true })
    expect((await getCategoryAmericanos(SEGUNDA, 2027, 2027))[0].results).toEqual([{ playerId: "bea", playerName: "BEA", step: "champion" }])
  })

  it("al publicar se cierra la inscripción, y al volver atrás no se vuelve a abrir sola", async () => {
    const id = await given("2027-03-26", "single", SEGUNDA)
    await setAmericanoRegistrationOpen(id, true)
    await saveAmericanoResults(categoryId(SEGUNDA), single({ ana: "champion" }))
    expect(await setAmericanoPublished(id, true)).toEqual({ ok: true })
    expect(table("s")[0]).toMatchObject({ status: "finished", registration_open: false })
    expect(await setAmericanoPublished(id, false)).toEqual({ ok: true })
    expect(table("s")[0]).toMatchObject({ status: "upcoming", registration_open: false })
  })

  it("abre, cierra y guarda la fecha de cierre", async () => {
    const id = await given("2027-06-20", "single")
    expect(await setAmericanoRegistrationOpen(id, true)).toEqual({ ok: false, error: expect.stringContaining("Faltan las categorías") })
    await setAmericanoCategories(id, [SEGUNDA])
    expect(await setAmericanoRegistrationOpen(id, true)).toEqual({ ok: true })
    expect(await setAmericanoRegistrationClosesOn(id, "2027-06-17")).toEqual({ ok: true })
    expect(table("s")[0]).toMatchObject({ registration_open: true, registration_closes_on: "2027-06-17" })
    await setAmericanoRegistrationOpen(id, false)
    expect(table("s")[0].registration_open).toBe(false)
    Object.assign(table("s")[0], { status: "finished" })
    expect(await setAmericanoRegistrationOpen(id, true)).toEqual({ ok: false, error: expect.stringContaining("ya está publicado") })
    for (const open of [true, false])
      expect(await setAmericanoRegistrationOpen("otro", open)).toEqual({ ok: false, error: "No se encontró el americano." })
  })
})
