import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { buildFixtureTables } from "@/lib/fixtures/dataset"
import { createMemoryClient, type FixtureTables } from "@/lib/fixtures/memoryClient"

// La página "Ranking y Carrera" solo lee, con la clave pública, y hace una sola
// lectura de cada tabla: las dos pestañas salen de los mismos torneos.

const db = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, unknown>[]>, reads: [] as string[], fail: "" }))
vi.mock("@/lib/supabase/public", () => ({
  createPublicClient: () => ({
    // El cliente en memoria lanza ante cualquier escritura.
    from(table: string) {
      db.reads.push(table)
      const query = createMemoryClient(db.tables).from(table)
      if (table === db.fail) query.then = (ok) => Promise.resolve({ data: null, error: { code: "", message: "sin conexión" }, count: null }).then(ok)
      return query
    },
  }),
}))
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => {
    throw new Error("la página pública usó el service role")
  },
}))
vi.mock("next/cache", () => ({ unstable_cache: <T,>(read: T) => read }))
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn() }),
}))

import RankingPage from "@/app/circuito-del-parque/ranking/page"
import type { RankingParams } from "@/lib/circuito/rankingView"
import { getRace, getRankingCategoryCount } from "../circuito/rankingPage"

const NOW = new Date("2027-06-10T15:00:00Z")
const render = async (params: RankingParams) =>
  renderToStaticMarkup(await RankingPage({ searchParams: Promise.resolve(params) }))

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW })
  db.tables = buildFixtureTables("en-juego", NOW) as FixtureTables
  db.reads = []
  db.fail = ""
  return () => vi.useRealTimers()
})

describe("render del Ranking y la Carrera", () => {
  it.each([{}, { tabla: "carrera" }, { anio: "2026" }])("%j: no escribe y no repite lecturas", async (params) => {
    const before = structuredClone(db.tables)
    expect(await render({ ...params, categoria: "caballeros-segunda-single" })).toContain("cdp-k-fila")
    expect(db.tables).toEqual(before)
    const count = (table: string) => db.reads.filter((t) => t === table).length
    expect(count("circuito_matches")).toBe(1)
    expect(count("circuito_participants")).toBe(1)
    expect(count("circuito_categories")).toBe(1)
  })

  it("quien está fuera de la Carrera no figura en ella y sigue en el Ranking de 12 meses", async () => {
    const categoria = "caballeros-segunda-single"
    const race = () => getRace(categoria, 2027, 2027)
    const [first, second] = (await race()).entries
    db.tables.circuito_race_exclusions = [{ player_id: first.playerId, category_slug: categoria, year: 2027 }]
    expect((await race()).entries[0]).toEqual(second)
    expect(await render({ tabla: "carrera", categoria })).not.toContain(first.playerName)
    expect(await render({ categoria })).toContain(first.playerName)
    // Es de esa categoría y ese año.
    db.tables.circuito_race_exclusions = [{ player_id: first.playerId, category_slug: categoria, year: 2028 }]
    expect((await race()).entries[0]).toEqual(first)
  })

  it("si falla una lectura, la página falla: no muestra un ranking incompleto", async () => {
    for (const table of ["circuito_ranking_points", "circuito_matches"]) {
      db.fail = table
      await expect(render({})).rejects.toThrow("sin conexión")
    }
  })

  it("el acceso de otras páginas no se cae con esa falla: queda sin texto", async () => {
    expect(await getRankingCategoryCount(2027, 2027)).toBeGreaterThan(0)
    db.fail = "circuito_ranking_points"
    expect(await getRankingCategoryCount(2027, 2027)).toBe(0)
  })
})
