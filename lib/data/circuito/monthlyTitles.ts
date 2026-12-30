import { countMonthlyTitles, type MonthlyTitles } from "@/lib/circuito/registration/promotion"
import { fetchAllRows } from "@/lib/data/fetchAll"
import { createPublicClient } from "@/lib/supabase/public"
import type { CircuitoCategoryRow, CircuitoEditionRow, CircuitoMatchRow, CircuitoParticipantRow } from "./types"
import { mayHaveTies, readTieChoices } from "./zoneTies"

type CategoryWithEdition = Pick<CircuitoCategoryRow, "id" | "name" | "slug" | "type" | "draw_size"> & {
  circuito_editions: Pick<CircuitoEditionRow, "id" | "year" | "month">
}

// Los ids van en la dirección de la consulta: de a pocos, para no pasar el largo máximo.
const CHUNK = 40

async function readByCategory<T extends { category_id: string }>(
  table: "circuito_participants" | "circuito_matches",
  categoryIds: string[],
): Promise<(categoryId: string) => T[]> {
  const chunks: string[][] = []
  for (let i = 0; i < categoryIds.length; i += CHUNK) chunks.push(categoryIds.slice(i, i + CHUNK))
  const results = await Promise.all(
    chunks.map((ids) =>
      fetchAllRows<T>((from, to) =>
        createPublicClient().from(table).select("*").in("category_id", ids).order("id").range(from, to),
      ),
    ),
  )
  const groups = new Map<string, T[]>()
  for (const { data, error } of results) {
    if (error || !data) throw new Error("No se pudieron leer los títulos del año.")
    for (const row of data) {
      const group = groups.get(row.category_id)
      if (group) group.push(row)
      else groups.set(row.category_id, [row])
    }
  }
  return (categoryId) => groups.get(categoryId) ?? []
}

/**
 * Títulos de torneos mensuales del año en esas categorías, para el aviso de ascenso
 * (I11): los de los otros torneos hasta el mes de `edition`, sin contar los que
 * vinieron después. Solo lee; una falla de lectura se lanza.
 */
export async function getMonthlyTitles(
  edition: Pick<CircuitoEditionRow, "id" | "year" | "month">,
  categorySlugs: readonly string[],
): Promise<MonthlyTitles> {
  if (categorySlugs.length === 0) return new Map()
  const { data, error } = await fetchAllRows<CategoryWithEdition>((from, to) =>
    createPublicClient()
      .from("circuito_categories")
      .select("id, name, slug, type, draw_size, circuito_editions!inner(id, year, month)")
      .in("slug", categorySlugs)
      .eq("circuito_editions.year", edition.year)
      .lte("circuito_editions.month", edition.month)
      .order("id")
      .range(from, to),
  )
  if (error || !data) throw new Error("No se pudieron leer los títulos del año.")
  const drawn = data.filter((c) => c.draw_size !== null && c.circuito_editions.id !== edition.id)
  if (drawn.length === 0) return new Map()

  const ids = drawn.map((c) => c.id)
  const [participantsOf, matchesOf, tieChoicesOf] = await Promise.all([
    readByCategory<CircuitoParticipantRow>("circuito_participants", ids),
    readByCategory<CircuitoMatchRow>("circuito_matches", ids),
    readTieChoices("category_id", drawn.filter((c) => mayHaveTies(edition.year, c.draw_size)).map((c) => c.id)),
  ])
  return countMonthlyTitles(
    drawn.map((c) => ({
      year: c.circuito_editions.year,
      categories: [
        {
          name: c.name,
          slug: c.slug,
          type: c.type,
          drawSize: c.draw_size,
          participants: participantsOf(c.id),
          matches: matchesOf(c.id),
          tieChoices: tieChoicesOf(c.id),
          shownNames: {},
        },
      ],
    })),
    edition.year,
  )
}
