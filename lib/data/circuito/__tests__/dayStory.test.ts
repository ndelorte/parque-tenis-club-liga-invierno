import { readFileSync } from "node:fs"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { buildFixtureTables } from "@/lib/fixtures/dataset"
import { createMemoryClient, type FixtureTables } from "@/lib/fixtures/memoryClient"

const db = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, unknown>[]>, fail: "" }))
vi.mock("@/lib/supabase/public", () => ({
  createPublicClient: () => {
    const client = createMemoryClient(db.tables)
    return {
      from: (table: string) => {
        if (table !== db.fail) return client.from(table as never)
        const query: Record<string, unknown> = { then: (resolve: (v: unknown) => unknown) => Promise.resolve({ data: null, error: { code: "XX000", message: "x" } }).then(resolve) }
        for (const method of ["select", "in", "eq", "order", "range"]) query[method] = () => query
        return query
      },
    }
  },
}))
vi.mock("next/cache", () => ({ unstable_cache: <T,>(read: T) => read }))

import { storyFileName } from "@/lib/circuito/dayStory"
import { getCircuitoCategoriesForEdition } from "../categories"
import { getMasterDayStory, getMonthlyDayStory, type DayStoryRead } from "../dayStory"
import { getCircuitoEditions } from "../editions"
import { getMmEditions } from "../../mid-master"

const NOW = new Date("2027-06-10T15:00:00Z")
const PRIVATE = { phone: "11-5555-0101", contact_phone: "11-5555-0102", email: "persona@example.com", dni: "30111222", birth_date: "1990-03-04" }

const monthly = async () => {
  const edition = (await getCircuitoEditions()).find((e) => e.slug === "circuito-2027-06")!
  return getMonthlyDayStory({ ...edition, status: "active" }, await getCircuitoCategoriesForEdition(edition.id))
}
const master = async (slug: string) => getMasterDayStory((await getMmEditions()).find((e) => e.slug === slug)!)
const rowsOf = ({ days }: DayStoryRead) => days.flatMap((d) => d.matches)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW })
  vi.spyOn(console, "error").mockImplementation(() => {})
  db.fail = ""
  db.tables = buildFixtureTables("en-juego", NOW) as FixtureTables
})

describe("lectura del cronograma del día", () => {
  it("un torneo mensual: los días cargados, en hora de Argentina y sin mezclar torneos", async () => {
    const read = await monthly()
    expect(read.days.map((d) => d.date)).toEqual(["2027-06-10", "2027-06-11", "2027-06-12"])
    expect(new Set(rowsOf(read).map((m) => m.venue?.name))).toEqual(new Set(["Parque Tenis", "Ducilo"]))
    expect(rowsOf(read).some((m) => m.round.startsWith("Repechaje, "))).toBe(true)
  })

  it.each(["mid-master-2027", "final-master-2027"])("%s", async (slug) => {
    db.tables = buildFixtureTables("master-en-juego", NOW) as FixtureTables
    const read = await master(slug)
    expect(read.days.length).toBeGreaterThan(0)
    expect(rowsOf(read).length).toBeGreaterThan(0)
    expect(read.days.some((d) => d.unconfirmed.open_slot > 0)).toBe(true)
    expect(rowsOf(read).flatMap((m) => m.sides.map((s) => s.name)).join()).not.toMatch(/definir|confirmar|Zona|Ganador/)
  })

  it("si falla una lectura se lanza: la imagen no puede salir incompleta sin aviso", async () => {
    const edition = (await getCircuitoEditions()).find((e) => e.slug === "circuito-2027-06")!
    const categories = await getCircuitoCategoriesForEdition(edition.id)
    for (const table of ["circuito_matches", "circuito_participants"]) {
      db.fail = table
      await expect(getMonthlyDayStory({ ...edition, status: "active" }, categories), table).rejects.toThrow("No se pudieron leer")
    }
    db.fail = ""
    db.tables = buildFixtureTables("master-en-juego", NOW) as FixtureTables
    const [mid] = await getMmEditions()
    for (const table of ["mid_master_categories", "mid_master_groups", "mid_master_participants", "mid_master_matches"]) {
      db.fail = table
      await expect(getMasterDayStory(mid), table).rejects.toThrow("No se pudieron leer")
    }
  })

  it("si fallan las sedes sale sin ninguna y se avisa; sin la migración 034, la de siempre", async () => {
    db.fail = "circuito_venues"
    const failed = await monthly()
    expect(failed.venuesKnown).toBe(false)
    expect(rowsOf(failed).every((m) => m.venue === null)).toBe(true)

    db.fail = ""
    delete db.tables.circuito_venues
    db.tables.circuito_matches.forEach((m) => delete m.venue_id)
    const missing = await monthly()
    expect(missing.venuesKnown).toBe(true)
    expect(new Set(rowsOf(missing).map((m) => m.venue?.name))).toEqual(new Set(["Parque Tenis"]))
  })
})

describe("ningún dato personal fuera del nombre (X1)", () => {
  it("aunque estén en las filas, no llegan al navegador ni al nombre del archivo", async () => {
    const contaminate = () => {
      for (const table of ["players", "circuito_participants", "circuito_matches", "mid_master_participants", "mid_master_matches"])
        db.tables[table]?.forEach((r) => Object.assign(r, PRIVATE))
    }
    contaminate()
    const reads = [await monthly()]
    db.tables = buildFixtureTables("master-en-juego", NOW) as FixtureTables
    contaminate()
    reads.push(await master("mid-master-2027"), await master("final-master-2027"))
    for (const read of reads) {
      expect(rowsOf(read).length).toBeGreaterThan(0)
      const sent = JSON.stringify(read) + storyFileName("circuito-2027-06", read.days[0].date, 1, 2)
      for (const value of Object.values(PRIVATE)) expect(sent).not.toContain(value)
      for (const match of rowsOf(read)) {
        expect(Object.keys(match).sort()).toEqual(["category", "round", "sides", "time", "venue"])
        for (const side of match.sides) expect(Object.keys(side).sort()).toEqual(["name", "seed"])
      }
    }
  })

  it("la lectura no toca las inscripciones ni los datos privados, y no se nombra el mínimo de inscriptos", () => {
    for (const file of [
      "lib/data/circuito/dayStory.ts",
      "lib/circuito/dayStory.ts",
      "lib/circuito/dayStoryLayout.ts",
      "components/admin/circuito/DayStorySection.tsx",
      "components/admin/circuito/DayStoryDownload.tsx",
      "components/admin/circuito/exportDayStory.ts",
      "components/circuito/storyCanvas.ts",
    ])
      expect(readFileSync(file, "utf-8"), file).not.toMatch(/registration|player_private|createAdminClient|phone|email|\bdni\b|birth|MIN_CONFIRMED|mínimo de inscriptos/i)
  })
})
