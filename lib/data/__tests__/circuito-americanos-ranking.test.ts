import { beforeEach, describe, expect, it, vi } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"
import { buildFixtureTables } from "@/lib/fixtures/dataset"
import { createMemoryClient } from "@/lib/fixtures/memoryClient"

// Los americanos en todo lo que sale del Ranking y de la Carrera (A5), y en lo que no los
// cuenta (A8), con el escenario de ejemplo "americanos".

const db = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, unknown>[]>, reads: new Set<string>() }))
vi.mock("@/lib/supabase/public", () => ({
  createPublicClient: () => ({
    from(table: string) {
      db.reads.add(table)
      const query = createMemoryClient(db.tables).from(table)
      // Como la base sin la migración 035.
      if (!(table in db.tables))
        query.then = (ok) => Promise.resolve({ data: null, error: { code: "PGRST205", message: "no table" }, count: null }).then(ok)
      return query
    },
  }),
}))
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }))
vi.mock("next/cache", () => ({ unstable_cache: <T,>(read: T) => read }))
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn() }),
}))

import RankingPage from "@/app/circuito-del-parque/ranking/page"
import type { RankingParams } from "@/lib/circuito/rankingView"
import { getMonthlyTitles } from "../circuito/monthlyTitles"
import { getCategoryScores } from "../circuito/ranking12Months"
import { getPlayedCategories, getRace, getRankingCategories } from "../circuito/rankingPage"
import { getMasterRace, getPlayedMasterCategories } from "../final-master"

const NOW = new Date("2027-12-10T15:00:00Z")
const SEGUNDA = "caballeros-segunda-single"
const MIXTO = "mixto-segunda-dobles"
const render = async (params: RankingParams) =>
  renderToStaticMarkup(await RankingPage({ searchParams: Promise.resolve(params) }))

const AMERICANO_TABLES = ["circuito_americanos", "circuito_americano_categories", "circuito_americano_results"]
const EXPECTED_MISSING = ["circuito_race_exclusions"]
function load(withMigration: boolean) {
  db.tables = { ...buildFixtureTables("americanos", NOW) }
  if (!withMigration) for (const table of AMERICANO_TABLES) delete db.tables[table]
  db.reads.clear()
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW })
  load(true)
  return () => vi.useRealTimers()
})

// Deja una categoría sin ningún punto de torneos mensuales.
function onlyAmericanos(slug: string) {
  const ids = db.tables.circuito_categories.filter((c) => c.slug === slug).map((c) => c.id)
  for (const table of ["circuito_ranking_points", "circuito_participants", "circuito_matches"])
    db.tables[table] = db.tables[table].filter((r) => !ids.includes(r.category_id))
}

describe("suman (A5)", () => {
  it("la Carrera de la web y la de los Master son la misma, con los americanos del año", async () => {
    const withAmericanos = (await getRace(SEGUNDA, 2027, 2027)).entries
    expect(await getMasterRace(SEGUNDA, 2027)).toEqual(withAmericanos)
    const played = withAmericanos.filter((e) => e.americanos)
    expect(played.length).toBeGreaterThan(0)
    // Cuatro publicados en 2027: a quien los jugó todos le queda uno afuera.
    expect(played.some((e) => e.americanos!.length === 4 && e.americanos!.filter((a) => a.counts).length === 3)).toBe(true)

    load(false)
    const without = new Map((await getRace(SEGUNDA, 2027, 2027)).entries.map((e) => [e.playerId, e]))
    for (const e of withAmericanos) {
      const added = (e.americanos ?? []).reduce((sum, a) => sum + (a.counts ? a.points : 0), 0)
      const before = without.get(e.playerId)
      expect(e.points).toBe((before?.points ?? 0) + added)
      expect([e.tournamentsPlayed, e.tournamentsWon]).toEqual([before?.tournamentsPlayed ?? 0, before?.tournamentsWon ?? 0])
    }
  })

  it("no lee ni suma los que no están publicados", async () => {
    const { americanos } = await getCategoryScores(SEGUNDA, { year: 2027, month: 1 })
    const finished = db.tables.circuito_americanos.filter((a) => a.status === "finished").map((a) => a.id)
    expect(americanos).toHaveLength(5)
    expect(americanos.every((a) => finished.includes(a.americanoId))).toBe(true)
    expect(db.tables.circuito_americanos.some((a) => a.status !== "finished" && String(a.date) < "2027-12-10")).toBe(true)
  })

  it("una categoría con puntos solo de americanos está en el selector, con sus jugadores y 0 torneos", async () => {
    onlyAmericanos(MIXTO)
    expect((await getRankingCategories(2027, 2027)).map((c) => c.slug)).toContain(MIXTO)
    for (const tabla of ["ranking", "carrera"]) {
      const html = await render({ categoria: MIXTO, tabla })
      expect(html).toContain("Doble Mixto Segunda</h2>")
      expect(html).toMatch(/class="cdp-k-jugados">0<\/td><td class="cdp-k-total">250</)
    }
  })
})

describe("no cuentan (A8)", () => {
  it("ni para las categorías jugadas de los Master ni para el aviso de ascenso", async () => {
    const edition = { id: "nueva", year: 2027, month: 12 }
    const all = async () => {
      onlyAmericanos(MIXTO)
      return {
        provisional: await getPlayedCategories(2027),
        masters: await getPlayedMasterCategories(2027),
        titles: await getMonthlyTitles(edition, [SEGUNDA, MIXTO]),
      }
    }
    const withAmericanos = await all()
    expect(withAmericanos.masters.map((c) => c.slug)).not.toContain(MIXTO)
    expect(withAmericanos.provisional.map((c) => c.slug)).not.toContain(MIXTO)
    expect(withAmericanos.titles.has(MIXTO)).toBe(false)
    expect(withAmericanos.titles.get(SEGUNDA)?.size).toBeGreaterThan(0)
    expect(AMERICANO_TABLES.filter((t) => db.reads.has(t))).toEqual([])

    load(false)
    expect(await all()).toEqual(withAmericanos)
  })
})

describe("sin la migración 035", () => {
  it.each([{}, { tabla: "carrera" }, { anio: "2026" }])("%j: sale lo mismo que con las tablas vacías", async (params) => {
    load(false)
    const missing = await render({ ...params, categoria: SEGUNDA })
    expect([...db.reads].filter((t) => !(t in db.tables) && !EXPECTED_MISSING.includes(t))).toEqual(["circuito_americanos"])
    for (const table of AMERICANO_TABLES) db.tables[table] = []
    expect(await render({ ...params, categoria: SEGUNDA })).toBe(missing)
    expect(missing).toContain("cdp-k-fila")
  })
})
