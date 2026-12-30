import { beforeEach, describe, expect, it, vi } from "vitest"
import { CIRCUITO_CATEGORIES_2027, CIRCUITO_FIXED_CATEGORIES } from "@/lib/circuito/fixedCategories"

const inserted = vi.hoisted(() => ({ categories: [] as { slug: string; sort_order: number }[] }))
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => ({
      insert: (rows: never) => {
        if (table === "circuito_categories") {
          inserted.categories = rows
          return Promise.resolve({ error: null })
        }
        return { select: () => ({ single: () => Promise.resolve({ data: { id: "e1" }, error: null }) }) }
      },
    }),
  }),
}))
vi.mock("@/lib/supabase/public", () => ({ createPublicClient: vi.fn() }))

import { createCircuitoEdition } from "../editions"

beforeEach(() => {
  inserted.categories = []
})

describe("createCircuitoEdition", () => {
  it.each([
    [2026, CIRCUITO_FIXED_CATEGORIES],
    [2027, CIRCUITO_CATEGORIES_2027],
  ])("una edición de %i nace con las categorías de su temporada, en orden", async (year, expected) => {
    await createCircuitoEdition({ slug: `circuito-${year}-12`, name: "Belgrado Open", month: 12, year })
    expect(inserted.categories.map((c) => c.slug)).toEqual(expected.map((c) => c.slug))
    expect(inserted.categories.map((c) => c.sort_order)).toEqual(expected.map((_, i) => i))
  })
})
