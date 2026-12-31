import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { SeedTieError, type SeedChoice } from "@/lib/circuito/drawSeeding"
import { createMemoryClient } from "@/lib/fixtures/memoryClient"

// El sorteo de 2027 de punta a punta: Ranking de 12 meses, empates y falta de la
// migración 032, sobre tablas en memoria. El panel escribe con el cliente de
// servicio; el Ranking se lee con el público (de solo lectura).

type Row = Record<string, unknown>
const db = vi.hoisted(() => ({
  tables: {} as Record<string, Record<string, unknown>[]>,
  writes: [] as string[],
  missing: "", // tabla que no existe
  failRead: "", // tabla que no se puede leer con el cliente público
  failWrite: "", // tabla en la que falla la escritura
}))
let nextId = 1

function table(name: string) {
  const filters: ((r: Row) => boolean)[] = []
  let op: "select" | "insert" | "update" | "delete" | "upsert" = "select"
  let values: Row | Row[] = {}
  let head = false
  let single = false
  const run = () => {
    if (name === db.missing) return { data: null, error: { code: "PGRST205", message: "no table" } }
    if (op !== "select" && name === db.failWrite) return { data: null, error: { code: "57014", message: "timeout" } }
    const rows = (db.tables[name] ??= [])
    if (op !== "select") db.writes.push(`${op} ${name}`)
    if (op === "insert") {
      const items = [values].flat().map((v) => ({ id: `n${nextId++}`, winner_id: null, score: null, is_walkover: false, ...v }))
      rows.push(...items)
      return { data: single ? items[0] : items, error: null }
    }
    if (op === "upsert") {
      const existing = rows.find((r) => r.category_id === (values as Row).category_id)
      if (existing) Object.assign(existing, values)
      else rows.push({ ...values })
      return { data: null, error: null }
    }
    const hit = rows.filter((r) => filters.every((f) => f(r)))
    if (op === "delete") db.tables[name] = rows.filter((r) => !hit.includes(r))
    if (op === "update") hit.forEach((r) => Object.assign(r, values))
    const copy = structuredClone(hit)
    return { data: head ? null : single ? (copy[0] ?? null) : copy, error: null, count: hit.length }
  }
  const set = (next: typeof op, v: Row | Row[] = {}) => ((op = next), (values = v), q)
  const q: Record<string, unknown> = {
    select: (_: string, o?: { head?: boolean }) => ((head = !!o?.head), q),
    insert: (v: Row) => set("insert", v),
    update: (v: Row) => set("update", v),
    upsert: (v: Row) => set("upsert", v),
    delete: () => set("delete"),
    eq: (k: string, v: unknown) => (filters.push((r) => r[k] === v), q),
    in: (k: string, v: unknown[]) => (filters.push((r) => v.includes(r[k])), q),
    limit: () => q,
    single: () => ((single = true), q),
    maybeSingle: () => ((single = true), q),
    then: (ok: (v: unknown) => unknown) => Promise.resolve().then(run).then(ok),
  }
  return q
}

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from: table }) }))
vi.mock("@/lib/supabase/public", () => ({
  createPublicClient: () => ({
    from(name: string) {
      const query = createMemoryClient(structuredClone(db.tables)).from(name) // copia: el cliente guarda índices de cada tabla
      if (name === db.failRead) query.then = (ok) => Promise.resolve({ data: null, error: { code: "", message: "sin conexión" }, count: null }).then(ok)
      return query
    },
  }),
}))

import { generateAndPersistCircuitoBracket } from "../bracket"
import { getDrawSeedingStatus } from "../drawSeeding"
import { addCircuitoParticipant, addCircuitoToConfirmParticipant, removeCircuitoParticipant } from "../participants"

const CAT = "cat"
const EDITION = { id: "e-2027-3", name: "Marzo", slug: "circuito-2027-03", year: 2027, month: 3 }

// Puntos ya guardados de un torneo terminado, sin cuadro (como los de la planilla).
function past(year: number, month: number, points: Record<string, number>) {
  const id = `${year}-${month}`
  db.tables.circuito_editions.push({ id: `e-${id}`, name: id, slug: id, year, month })
  db.tables.circuito_categories.push({ id: `c-${id}`, slug: "segunda", edition_id: `e-${id}`, draw_size: null })
  for (const [player_id, value] of Object.entries(points))
    db.tables.circuito_ranking_points.push({ id: `${id}-${player_id}`, category_id: `c-${id}`, edition_id: `e-${id}`, player_id, points: value })
}

function setup(players: string[], edition = EDITION) {
  db.tables = {
    circuito_editions: [edition],
    circuito_categories: [{ id: CAT, slug: "segunda", type: "single", edition_id: edition.id, draw_size: null, circuito_editions: edition }],
    circuito_participants: players.map((id) => ({
      id: `x-${id}`, category_id: CAT, player_id: id, player_2_id: null, display_name: id, seed: null,
    })),
    circuito_matches: [],
    circuito_ranking_points: [],
    circuito_draw_rankings: [],
    players: ["ana", "bea", "caro", "dana", "eva", "fer", "gabi", "hilda", "ines", "juana"].map((id) => ({ id, display_name: id })),
  }
}

// Preclasificados, del 1 en adelante, por ficha.
const seeds = () =>
  db.tables.circuito_participants
    .filter((p) => p.seed !== null)
    .sort((a, b) => Number(a.seed) - Number(b.seed))
    .map((p) => p.player_id)
const category = () => db.tables.circuito_categories.find((c) => c.id === CAT)!
const tiesOf = async (run: Promise<unknown>) => {
  const error = await run.then(() => null, (e: unknown) => e)
  expect(error).toBeInstanceOf(SeedTieError)
  return (error as SeedTieError).ties
}
// Corre algo que tiene que fallar y comprueba que no escribió nada.
async function untouched(run: () => Promise<unknown>) {
  const before = structuredClone(db.tables)
  db.writes = []
  const result = await run()
  expect(db.writes).toEqual([])
  expect(db.tables).toEqual(before)
  return result
}

beforeEach(() => {
  Object.assign(db, { writes: [], missing: "", failRead: "", failWrite: "" })
  nextId = 1
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-03-02T12:00:00-03:00") })
  vi.spyOn(console, "error").mockImplementation(() => {})
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe("de dónde salen los preclasificados", () => {
  const history = () => {
    past(2026, 3, { caro: 1000, dana: 50 }) // el mismo torneo, un año antes
    past(2026, 6, { ana: 1000, bea: 50 })
    past(2027, 1, { ana: 200, bea: 800 })
  }

  it("también cuentan los americanos vigentes el día del sorteo", async () => {
    setup(["ana", "bea", "caro", "dana", "eva"])
    history()
    const americano = (id: string, date: string, player_id: string) => {
      db.tables.circuito_americanos.push({ id, date, kind: "single", status: "finished", awards_points: true })
      db.tables.circuito_americano_categories.push({ id: `c-${id}`, americano_id: id, category_slug: "segunda" })
      db.tables.circuito_americano_results.push({ id: `r-${id}`, category_id: `c-${id}`, player_id, step: "champion" })
    }
    Object.assign(db.tables, { circuito_americanos: [], circuito_americano_categories: [], circuito_americano_results: [] })
    americano("vigente", "2026-03-02", "eva") // hoy cumple 12 meses
    americano("vencido", "2026-03-01", "dana")
    await generateAndPersistCircuitoBracket(CAT)
    expect(seeds()).toEqual(["ana", "caro", "bea", "eva", "dana"])
  })

  it("2027: el Ranking de 12 meses, con los puntos del mismo mes del año anterior", async () => {
    setup(["ana", "bea", "caro", "dana", "eva"])
    history()
    await generateAndPersistCircuitoBracket(CAT)
    // En la tabla anual Bea (800) está antes que Ana (200), y Caro no tiene puntos.
    expect(seeds()).toEqual(["ana", "caro", "bea", "dana"])
    expect(category().draw_size).toBe(5)
  })

  it("2026: el ranking anual, sin leer ni guardar nada nuevo", async () => {
    vi.setSystemTime(new Date("2026-07-01T12:00:00-03:00"))
    setup(["ana", "bea", "caro", "dana"], { ...EDITION, id: "e-2026-7", slug: "circuito-2026-07", year: 2026, month: 7 })
    past(2025, 9, { dana: 2000 })
    past(2026, 3, { bea: 400 })
    past(2026, 6, { ana: 400 }) // empata con Bea en todo
    db.missing = "circuito_draw_rankings"
    await generateAndPersistCircuitoBracket(CAT)
    expect(seeds()).toEqual(["ana", "bea"])
    expect(db.tables.circuito_draw_rankings).toEqual([])
  })

  it("al rehacerlo da el mismo orden, aunque después hayan cambiado los puntos o el mes", async () => {
    setup(["ana", "bea", "caro", "dana", "eva"])
    history()
    await generateAndPersistCircuitoBracket(CAT)
    past(2027, 2, { eva: 1000, dana: 650 }) // febrero se cargó tarde
    vi.setSystemTime(new Date("2027-04-10T12:00:00-03:00"))
    await addCircuitoParticipant({ categoryId: CAT, playerId: "fer" })
    expect(seeds()).toEqual(["ana", "caro", "bea", "dana"])
    await removeCircuitoParticipant("x-ana")
    expect(seeds()).toEqual(["caro", "bea", "dana"])
  })

  it("si queda sin cuadro, el próximo sorteo usa el Ranking de ese día", async () => {
    setup(["ana", "bea", "caro", "dana"])
    history()
    await generateAndPersistCircuitoBracket(CAT)
    await removeCircuitoParticipant("x-dana")
    expect(category().draw_size).toBeNull()
    past(2027, 2, { eva: 650, bea: 1000 })
    await addCircuitoParticipant({ categoryId: CAT, playerId: "eva" })
    await generateAndPersistCircuitoBracket(CAT)
    expect(seeds()).toEqual(["bea", "ana", "caro", "eva"])
  })

  it.each(["circuito_ranking_points", "circuito_matches", "circuito_categories"])(
    "si no se puede leer %s no sortea: no lo toma como «sin ranking»",
    async (name) => {
      setup(["ana", "bea", "caro", "dana"])
      history()
      db.failRead = name
      await untouched(() => expect(generateAndPersistCircuitoBracket(CAT)).rejects.toThrow("No se pudo leer el Ranking"))
    },
  )
})

describe("puesto compartido", () => {
  const TIED = { ana: 400, bea: 400, caro: 200 }
  const all = ["ana", "bea", "caro", "dana", "eva"]
  const bea: SeedChoice[] = [{ picked: ["bea", "ana"], among: ["ana", "bea"] }]

  it("generar: avisa el empate y no sortea; con la elección, sí", async () => {
    setup(all)
    past(2026, 6, TIED)
    const ties = await untouched(() => tiesOf(generateAndPersistCircuitoBracket(CAT)))
    expect(ties).toEqual([
      { position: 1, firstSeed: 1, slots: 2, entrants: [{ id: "ana", name: "ana" }, { id: "bea", name: "bea" }] },
    ])
    await generateAndPersistCircuitoBracket(CAT, bea)
    expect(seeds()).toEqual(["bea", "ana", "caro"])
  })

  it("rehacer con lo ya elegido no vuelve a preguntar", async () => {
    setup(all)
    past(2026, 6, TIED)
    await generateAndPersistCircuitoBracket(CAT, bea)
    await addCircuitoToConfirmParticipant(CAT)
    await addCircuitoParticipant({ categoryId: CAT, playerId: "fer" })
    await removeCircuitoParticipant("x-caro")
    expect(seeds()).toEqual(["bea", "ana"])
    expect(category().draw_size).toBe(6)
  })

  it("agregar a alguien que empata: pregunta sin tocar el cuadro ni la lista, y con la elección lo inscribe", async () => {
    setup(["ana", "bea", "caro", "dana"])
    past(2026, 6, { ana: 400, bea: 200, eva: 200 })
    await generateAndPersistCircuitoBracket(CAT)
    const add = (seedChoices?: SeedChoice[]) => addCircuitoParticipant({ categoryId: CAT, playerId: "eva", seedChoices })
    const [tie] = (await untouched(() => tiesOf(add()))) as Awaited<ReturnType<typeof tiesOf>>
    expect(tie.entrants.map((e) => e.name)).toEqual(["bea", "eva"])
    await add([{ picked: ["eva", "bea"], among: ["bea", "eva"] }])
    expect(seeds()).toEqual(["ana", "eva", "bea"])
    expect(category().draw_size).toBe(5)
  })

  it("quitar a alguien que deja un lugar en el corte de los 8: pregunta quién entra", async () => {
    const ten = db_players()
    setup(ten)
    // Los 8 primeros, distintos; ines y juana comparten el 9.
    past(2026, 6, Object.fromEntries(ten.map((id, i) => [id, i < 8 ? 1000 - i : 50])))
    await generateAndPersistCircuitoBracket(CAT)
    expect(seeds()).toEqual(ten.slice(0, 8))
    const [tie] = (await untouched(() => tiesOf(removeCircuitoParticipant("x-ana")))) as Awaited<ReturnType<typeof tiesOf>>
    expect(tie).toMatchObject({ position: 9, firstSeed: 8, slots: 1 })
    await removeCircuitoParticipant("x-ana", [{ picked: ["juana"], among: ["ines", "juana"] }])
    expect(seeds()).toEqual([...ten.slice(1, 8), "juana"])
  })

  it.each([
    ["agregar", () => addCircuitoParticipant({ categoryId: CAT, playerId: "fer" })],
    ["agregar «A confirmar»", () => addCircuitoToConfirmParticipant(CAT)],
    ["quitar", () => removeCircuitoParticipant("x-eva")],
  ])("si falla la lectura del Ranking al %s, la categoría queda como estaba", async (_, run) => {
    setup(all)
    past(2026, 6, { ana: 400 })
    await generateAndPersistCircuitoBracket(CAT)
    db.tables.circuito_draw_rankings = [] // sorteada sin la migración
    db.failRead = "circuito_ranking_points"
    await untouched(() => expect(run()).rejects.toThrow("No se pudo leer el Ranking"))
  })

  it("si no se puede guardar el orden del sorteo tampoco se toca nada", async () => {
    setup(all)
    past(2026, 6, { ana: 400 })
    await generateAndPersistCircuitoBracket(CAT)
    db.failWrite = "circuito_draw_rankings"
    await untouched(() => expect(removeCircuitoParticipant("x-eva")).rejects.toThrow("no se cambió nada"))
  })
})

describe("sin la migración 032", () => {
  it("sortea, y al rehacer conserva lo elegido desde el sorteo anterior", async () => {
    setup(["ana", "bea", "caro", "dana"])
    past(2026, 3, { ana: 400, bea: 400 }) // el mismo mes del año anterior
    db.missing = "circuito_draw_rankings"
    await tiesOf(generateAndPersistCircuitoBracket(CAT))
    await generateAndPersistCircuitoBracket(CAT, [{ picked: ["bea", "ana"], among: ["ana", "bea"] }])
    await addCircuitoParticipant({ categoryId: CAT, playerId: "eva" })
    expect(seeds()).toEqual(["bea", "ana"])
    expect(category().draw_size).toBe(5)
  })

  it("el panel lo sabe", async () => {
    setup(["ana"])
    const status = () => getDrawSeedingStatus({ slug: "segunda", draw_size: null }, EDITION, [])
    expect((await status()).migrationMissing).toBe(false)
    db.missing = "circuito_draw_rankings"
    expect((await status()).migrationMissing).toBe(true)
  })
})

describe("nadie de la categoría tiene puntos", () => {
  const people = () => db.tables.circuito_participants as unknown as Parameters<typeof getDrawSeedingStatus>[2]
  const canPick = async () => (await getDrawSeedingStatus(category() as never, EDITION, people())).canPickSeeds

  it("se pueden elegir los preclasificados, o sortear sin ninguno", async () => {
    setup(["ana", "bea", "caro", "dana"])
    past(2026, 6, { ines: 1000 }) // tiene puntos, pero no se anotó
    expect(await canPick()).toBe(true)
    await generateAndPersistCircuitoBracket(CAT)
    expect(seeds()).toEqual([])
    expect(await canPick()).toBe(false) // ya sorteada
  })

  it("los elegidos quedan, y siguen al rehacer", async () => {
    setup(["ana", "bea", "caro", "dana"])
    await generateAndPersistCircuitoBracket(CAT, [{ picked: ["dana", "bea"], among: ["ana", "bea", "caro", "dana"] }])
    await addCircuitoParticipant({ categoryId: CAT, playerId: "eva" })
    expect(seeds()).toEqual(["dana", "bea"])
  })

  it("si uno tiene puntos, manda el Ranking", async () => {
    setup(["ana", "bea", "caro", "dana"])
    past(2026, 6, { ana: 50 })
    expect(await canPick()).toBe(false)
  })
})

function db_players() {
  return ["ana", "bea", "caro", "dana", "eva", "fer", "gabi", "hilda", "ines", "juana"]
}
