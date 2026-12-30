import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { buildFixtureTables } from "@/lib/fixtures/dataset"
import { createMemoryClient, type FixtureTables } from "@/lib/fixtures/memoryClient"
import type { FixtureScenario } from "@/lib/fixtures/mode"

// Las páginas del Final Master y del Mid Master solo leen, con la clave pública.

const db = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, unknown>[]> }))
// El cliente en memoria lanza ante cualquier escritura.
vi.mock("@/lib/supabase/public", () => ({ createPublicClient: () => createMemoryClient(db.tables) }))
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

import EdicionPage from "@/app/circuito-del-parque/especiales/[edition]/page"
import CategoriaPage from "@/app/circuito-del-parque/especiales/[edition]/categorias/[slug]/page"
import FinalMasterPage from "@/app/circuito-del-parque/final-master/page"

const NOW = new Date("2027-06-10T15:00:00Z")
const load = (scenario: FixtureScenario) => {
  db.tables = buildFixtureTables(scenario, NOW) as FixtureTables
}
const edicion = async (edition: string) =>
  renderToStaticMarkup(await EdicionPage({ params: Promise.resolve({ edition }) }))
const categoria = async (edition: string, slug: string) =>
  renderToStaticMarkup(await CategoriaPage({ params: Promise.resolve({ edition, slug }) }))
const provisoria = async (categoria?: string) =>
  renderToStaticMarkup(await FinalMasterPage({ searchParams: Promise.resolve({ categoria }) }))

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW })
  vi.stubEnv("FINAL_MASTER_YEAR", "")
  return () => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
  }
})

describe("render de los Master", () => {
  it("no escribe en la base", async () => {
    load("master-en-juego")
    const before = structuredClone(db.tables)
    for (const edition of ["final-master-2027", "mid-master-2027", "final-master-2026"]) {
      expect(await edicion(edition)).toContain("Los 8 clasificados")
      expect(await categoria(edition, "caballeros-segunda-single")).toContain("Los dos primeros pasan a semifinales")
    }
    expect(db.tables).toEqual(before)
    load("en-juego")
    const second = structuredClone(db.tables)
    expect(await provisoria("caballeros-segunda-single")).toContain("Puestos de hoy en la Carrera 2027, que suma")
    expect(db.tables).toEqual(second)
  })

  it("la foto del Final Master no aparece en el Mid Master", async () => {
    load("master-en-juego")
    expect(await edicion("final-master-2027")).toContain("final-master-2026.jpg")
    expect(await edicion("mid-master-2027")).not.toContain("final-master-2026.jpg")
  })

  it("los enlaces de cada cuadro van a /categorias/ y la categoría vuelve a la edición", async () => {
    load("master-en-juego")
    const base = "/circuito-del-parque/especiales/final-master-2027"
    expect(await edicion("final-master-2027")).toContain(`href="${base}/categorias/caballeros-segunda-single"`)
    expect(await categoria("final-master-2027", "caballeros-segunda-single")).toContain(`href="${base}"`)
  })

  it("un borrador no se ve: 404", async () => {
    load("master-en-juego")
    for (const table of Object.values(db.tables))
      for (const r of table) if (r.slug === "final-master-2027") r.status = "upcoming"
    await expect(edicion("final-master-2027")).rejects.toThrow()
    await expect(categoria("final-master-2027", "caballeros-segunda-single")).rejects.toThrow()
    // La ruta corta no redirige: muestra la clasificación provisoria.
    expect(await provisoria()).toContain("Clasificación provisoria")
  })

  it("publicado, la ruta corta lleva a la edición", async () => {
    load("master-en-juego")
    await expect(provisoria()).rejects.toMatchObject({ digest: expect.stringContaining("final-master-2027") })
  })

  it("provisoria de dobles: la regla de las parejas, sin avisos de algo sin definir", async () => {
    load("en-juego")
    const html = await provisoria("caballeros-primera-dobles")
    expect(html).toContain("Doble Caballeros Primera")
    expect(html).toContain("Cada clasificado elige su pareja.")
    expect(html).not.toMatch(/falta definir/i)
    expect(await provisoria("caballeros-primera-single")).not.toContain("elige su pareja")
  })

  it("ofrece solo las categorías jugadas en el año, no las que sumaron el anterior", async () => {
    const enero = new Date("2027-01-15T15:00:00Z")
    vi.setSystemTime(enero)
    db.tables = buildFixtureTables("en-juego", enero) as FixtureTables
    const played = new Set(
      db.tables.circuito_ranking_points
        .filter((p) => db.tables.circuito_editions.find((e) => e.id === p.edition_id)?.year === 2027)
        .map((p) => db.tables.circuito_categories.find((c) => c.id === p.category_id)?.slug),
    )
    // Un pedido por una categoría sin jugar en 2027 muestra la primera jugada.
    const html = await provisoria("damas-primera-dobles")
    const offered = [...html.matchAll(/value="[^"]*categoria=([^"]+)"/g)].map((m) => m[1])
    expect(new Set(offered)).toEqual(played)
    expect(played.has("damas-primera-dobles")).toBe(false)
    expect(offered).toHaveLength(played.size)
    expect(html).not.toContain("Nadie sumó puntos")
  })

  it("sin datos: la página existe y lo dice", async () => {
    load("vacio")
    expect(await provisoria()).toContain("Nadie sumó puntos todavía en 2027.")
  })
})
