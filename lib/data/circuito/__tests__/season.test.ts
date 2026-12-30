import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { buildFixtureTables } from "@/lib/fixtures/dataset"
import { createMemoryClient, type FixtureTables } from "@/lib/fixtures/memoryClient"

const db = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, unknown>[]> }))
vi.mock("@/lib/supabase/public", () => ({ createPublicClient: () => createMemoryClient(db.tables) }))

import CircuitoPage from "@/app/circuito-del-parque/page"
import TorneoPage from "@/app/circuito-del-parque/torneos/[edition]/page"
import { getCircuitoSeason } from "../season"

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] })
  vi.stubEnv("FINAL_MASTER_YEAR", "")
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

// Una edición creada en su propio mes: guardada "active" y sin ningún partido.
function createdThisMonth(tables: FixtureTables, slug: string, registration_open: boolean): FixtureTables {
  const { id } = tables.circuito_editions.find((e) => e.slug === slug)!
  const categories = new Set(tables.circuito_categories.filter((c) => c.edition_id === id).map((c) => c.id))
  return {
    ...tables,
    circuito_editions: tables.circuito_editions.map((e) =>
      e.id === id ? { ...e, status: "active", registration_open } : e,
    ),
    circuito_matches: tables.circuito_matches.filter((m) => !categories.has(m.category_id)),
  }
}

const landing = async (slug: string) =>
  renderToStaticMarkup(await TorneoPage({ params: Promise.resolve({ edition: slug }) }))

describe("torneo del mes cargado y sin sortear", () => {
  it.each([
    [true, "Inscripción abierta"],
    [false, "Próximo torneo"],
  ])("solo (inscripción abierta: %s): la entrada lo muestra como próximo, con los últimos campeones", async (open, text) => {
    const now = new Date("2027-06-10T15:00:00Z")
    vi.setSystemTime(now)
    db.tables = createdThisMonth(buildFixtureTables("sin-torneo", now), "circuito-2027-06", open)

    expect((await getCircuitoSeason({ year: 2027, month: 6 })).active).toEqual([])
    const html = renderToStaticMarkup(await CircuitoPage())
    expect(html).toMatch(/<h1[^>]*><span>Halle<\/span>/)
    expect(html).toContain(text)
    expect(html).toContain("Últimos campeones")
    expect(await landing("circuito-2027-06")).not.toMatch(/en juego/i)
  })

  it("con el del mes anterior en juego: la entrada va directo a ese, que anuncia la inscripción", async () => {
    const now = new Date("2027-01-15T15:00:00Z")
    vi.setSystemTime(now)
    db.tables = createdThisMonth(buildFixtureTables("varios-en-juego", now), "circuito-2027-01", true)

    const { active } = await getCircuitoSeason({ year: 2027, month: 1 })
    expect(active.map((a) => a.tournament.slug)).toEqual(["circuito-2026-12"])
    await expect(CircuitoPage()).rejects.toMatchObject({
      digest: expect.stringContaining("/circuito-del-parque/torneos/circuito-2026-12;307"),
    })
    expect(await landing("circuito-2026-12")).toContain("Inscripción abierta")
  })
})
