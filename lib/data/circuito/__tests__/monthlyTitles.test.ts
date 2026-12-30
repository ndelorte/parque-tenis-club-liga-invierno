import { beforeEach, describe, expect, it, vi } from "vitest"
import { drawCategory } from "@/lib/circuito/__tests__/drawCategory"
import { categoryOutcome } from "@/lib/circuito/tournamentLanding"
import { createMemoryClient, type FixtureTables } from "@/lib/fixtures/memoryClient"

const db = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, unknown>[]> }))
vi.mock("@/lib/supabase/public", () => ({ createPublicClient: () => createMemoryClient(db.tables as FixtureTables) }))

import { getMonthlyTitles } from "../monthlyTitles"

const SLUG = "caballeros-segunda-single"

// Un torneo de 8 terminado, ganado por la ficha `champion`.
function tournament(month: number, champion: string, year = 2027) {
  const category = { id: `c${year}-${month}`, name: "Caballeros Segunda", slug: SLUG, type: "single" as const }
  const drawn = drawCategory(8, 99, 0, { key: category.id })
  const { championId } = categoryOutcome({ ...category, drawSize: 8, shownNames: {}, ...drawn }, year)
  return {
    edition: { id: `e${year}-${month}`, year, month, slug: "x", name: "X", status: "finished" },
    category: { ...category, draw_size: 8, edition_id: `e${year}-${month}` },
    participants: drawn.participants.map((p) => ({
      ...p, category_id: category.id, player_id: p.id === championId ? champion : `otro-${p.id}`, player_2_id: null,
    })),
    matches: drawn.matches.map((m) => ({ ...m, category_id: category.id })),
  }
}
beforeEach(() => {
  const all = [tournament(1, "ana"), tournament(2, "ana"), tournament(5, "ana"), tournament(6, "bea", 2026)]
  db.tables = {
    circuito_editions: all.map((t) => t.edition),
    circuito_categories: all.map((t) => t.category),
    circuito_participants: all.flatMap((t) => t.participants),
    circuito_matches: all.flatMap((t) => t.matches) as unknown as Record<string, unknown>[],
  }
})
const titles = async (id: string, month: number) =>
  [...((await getMonthlyTitles({ id, year: 2027, month }, [SLUG])).get(SLUG) ?? [])]

describe("getMonthlyTitles", () => {
  it("cuenta los torneos del año hasta ese mes: ni los de después ni los de otro año", async () => {
    expect(await titles("nuevo", 3)).toEqual([["ana", 2]])
    expect(await titles("nuevo", 6)).toEqual([["ana", 3]])
  })

  it("no cuenta el propio torneo: el aviso es por lo que ganó antes", async () => {
    expect(await titles("e2027-2", 2)).toEqual([["ana", 1]])
  })

  it("sin categorías no lee nada; si falla la lectura, lo dice", async () => {
    db.tables.circuito_matches = [{ id: "sin-las-otras-columnas" }]
    expect((await getMonthlyTitles({ id: "x", year: 2027, month: 3 }, [])).size).toBe(0)
    await expect(titles("x", 3)).rejects.toThrow("títulos")
  })
})
