import { rankingCategorySlug, type CategoryScores, type CategoryTournament } from "@/lib/circuito/ranking12Months"
import type { YearMonth } from "@/lib/circuito/seasonTournaments"
import { categoryPoints } from "@/lib/circuito/tournamentLivePoints"
import { fetchAllRows } from "@/lib/data/fetchAll"
import { createPublicClient } from "@/lib/supabase/public"
import { getCategoryAmericanos } from "./americanos"
import type { CircuitoCategoryRow, CircuitoEditionRow, CircuitoMatchRow, CircuitoParticipantRow } from "./types"
import { mayHaveTies, readTieChoices } from "./zoneTies"

type CategoryWithEdition = Pick<CircuitoCategoryRow, "id" | "slug" | "draw_size"> & {
  circuito_editions: Pick<CircuitoEditionRow, "id" | "name" | "year" | "month">
}
interface SavedPoints {
  category_id: string
  player_id: string
  points: number
  players: { display_name: string } | null
}

// Un error de lectura lanza: un ranking al que le faltan torneos no se distingue
// de uno correcto (COR-05).
async function readAll<T>(what: string, fetchPage: Parameters<typeof fetchAllRows<T>>[0]): Promise<T[]> {
  const { data, error } = await fetchAllRows<T>(fetchPage)
  if (error || !data) throw new Error(`Error leyendo ${what}: ${error?.message ?? "sin datos"}`)
  return data
}

function groupByCategory<T extends { category_id: string }>(rows: readonly T[]): (categoryId: string) => T[] {
  const groups = new Map<string, T[]>()
  for (const row of rows) {
    const group = groups.get(row.category_id)
    if (group) group.push(row)
    else groups.set(row.category_id, [row])
  }
  return (categoryId) => groups.get(categoryId) ?? []
}

/**
 * Lo que suma en una categoría, para buildTwelveMonthRanking y buildRace: torneos mensuales
 * y americanos del año de `today`, el anterior y el siguiente. Solo lee. Es la única
 * entrada: el Ranking, la Carrera, el sorteo y los Master cuentan lo mismo.
 */
export async function getCategoryScores(categorySlug: string, today: YearMonth): Promise<CategoryScores> {
  const [tournaments, americanos] = await Promise.all([
    getCategoryTournaments(categorySlug, today),
    getCategoryAmericanos(categorySlug, today.year - 1, today.year + 1),
  ])
  return { tournaments, americanos }
}

/** Los torneos mensuales, con sus puntos. Para una tabla, getCategoryScores. */
export async function getCategoryTournaments(categorySlug: string, today: YearMonth): Promise<CategoryTournament[]> {
  const supabase = createPublicClient()
  const inWindow = await readAll<CategoryWithEdition>("las categorías", (from, to) =>
    supabase
      .from("circuito_categories")
      .select("id, slug, draw_size, circuito_editions!inner(id, name, year, month)")
      .gte("circuito_editions.year", today.year - 1)
      .lte("circuito_editions.year", today.year + 1)
      .order("id")
      .range(from, to),
  )
  const categories = inWindow.filter((c) => rankingCategorySlug(c.slug, c.circuito_editions.year) === categorySlug)
  if (categories.length === 0) return []

  const ids = categories.map((c) => c.id)
  const [saved, participants, matches, tieChoicesOf] = await Promise.all([
    readAll<SavedPoints>("los puntos", (from, to) =>
      supabase
        .from("circuito_ranking_points")
        .select("category_id, player_id, points, players(display_name)")
        .in("category_id", ids)
        .gt("points", 0)
        .order("id")
        .range(from, to),
    ),
    readAll<CircuitoParticipantRow>("los participantes", (from, to) =>
      supabase.from("circuito_participants").select("*").in("category_id", ids).order("id").range(from, to),
    ),
    readAll<CircuitoMatchRow>("los partidos", (from, to) =>
      supabase.from("circuito_matches").select("*").in("category_id", ids).order("id").range(from, to),
    ),
    readTieChoices("category_id", categories.filter((c) => mayHaveTies(c.circuito_editions.year, c.draw_size)).map((c) => c.id)),
  ])
  const savedOf = groupByCategory(saved)
  const participantsOf = groupByCategory(participants)
  const matchesOf = groupByCategory(matches)

  const computed = categories.map((c) => ({
    edition: c.circuito_editions,
    ...categoryPoints({
      year: c.circuito_editions.year,
      month: c.circuito_editions.month,
      drawSize: c.draw_size,
      participants: participantsOf(c.id),
      matches: matchesOf(c.id),
      tieChoices: tieChoicesOf(c.id),
      savedPoints: new Map(savedOf(c.id).map((row) => [row.player_id, row.points])),
    }),
  }))

  // Los nombres vienen con los puntos guardados; puede faltar el de alguien que
  // solo suma en vivo.
  const names = new Map(saved.map((row) => [row.player_id, row.players?.display_name]))
  const unnamed = [...new Set(computed.flatMap((c) => [...c.points.keys()]))].filter((id) => !names.has(id))
  if (unnamed.length > 0) {
    const players = await readAll<{ id: string; display_name: string }>("los jugadores", (from, to) =>
      supabase.from("players").select("id, display_name").in("id", unnamed).order("id").range(from, to),
    )
    for (const p of players) names.set(p.id, p.display_name)
  }

  return computed.map(({ edition, progress, points }) => ({
    editionId: edition.id,
    editionName: edition.name,
    year: edition.year,
    month: edition.month,
    progress,
    points: [...points].map(([playerId, value]) => ({ playerId, playerName: names.get(playerId) ?? "—", points: value })),
  }))
}
