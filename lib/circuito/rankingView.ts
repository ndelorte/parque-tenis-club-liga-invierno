// Modelo de la página "Ranking y Carrera": qué pestaña y año se ven, qué
// categorías ofrece el selector y cómo se muestra cada fila. Presentación pura:
// los puntos y el orden salen de ranking12Months.ts, igual que los puestos del
// Ranking; los de la Carrera se numeran acá con el mismo criterio (sameLevel).
// El corte de los 8 sale de masterQualifiers.ts.

import type { AnnualRanking, AnnualRankingEntry } from "./buildAnnualRanking"
import { AMERICANO_STEPS } from "./americanos"
import type { PlayerAmericano } from "./americanoPoints"
import { displayWidthEm } from "./displayText"
import { fixedCategoriesForYear, orderRankedCategories, type RankedCategory } from "./fixedCategories"
import { MASTER_QUALIFIERS, masterQualifiers, sameLevel } from "./masterQualifiers"
import { isGrandSlamMonth } from "./pointsTable"
import { rankingCategorySlug, type TwelveMonthRanking } from "./ranking12Months"
import { CIRCUITO_FIRST_YEAR, resolveRankingYear, type RankingTab } from "./rankingYear"
import { RULES_2027_FROM_YEAR } from "./season"
import { MONTH_NAMES } from "./seasonCalendar"
import { dateParts } from "@/lib/dates/dateOnly"
import type { NameLinks } from "@/lib/players/profiles/links"

export interface RankingParams {
  categoria?: string | string[]
  anio?: string | string[]
  tabla?: string | string[]
}

/**
 * Pestaña y año que pide la URL. El Ranking de 12 meses es siempre el de hoy: un
 * año anterior (`?anio=`) es la Carrera de ese año, la suma de enero a diciembre.
 */
export function resolveRankingTab({ anio, tabla }: RankingParams, currentYear: number): { tab: RankingTab; year: number } {
  const year = resolveRankingYear(anio, currentYear)
  return { tab: year !== currentYear || tabla === "carrera" ? "carrera" : "ranking", year }
}

/**
 * Categorías donde alguien tiene puntos, una sola vez y en el orden fijo. Las de
 * "+50" de 2026 son +50 Primera (rankingCategorySlug); hasta 2026 conservan el
 * nombre con el que se jugaron.
 */
export function rankingCategories(found: readonly (RankedCategory & { year: number })[], year: number): RankedCategory[] {
  const bySlug = new Map<string, RankedCategory & { year: number }>()
  for (const category of found) {
    const slug = rankingCategorySlug(category.slug, category.year)
    const known = bySlug.get(slug)
    if (!known || known.year < category.year) bySlug.set(slug, { ...category, slug })
  }
  const fixed = new Map(fixedCategoriesForYear(year).map((c) => [c.slug, c.name]))
  const categories = [...bySlug.values()].map(({ name, slug, type }) => ({ name: fixed.get(slug) ?? name, slug, type }))
  // Los slugs ya son los de 2027.
  return orderRankedCategories(categories, RULES_2027_FROM_YEAR)
}

/** La categoría pedida (también con el slug de 2026) o, si no tiene puntos, la primera. */
export function selectRankingCategory(
  categories: readonly RankedCategory[],
  requested: string | string[] | undefined,
): RankedCategory | null {
  const bySlug = (slug: string) => categories.find((c) => c.slug === slug)
  const found =
    typeof requested === "string"
      ? (bySlug(requested) ?? bySlug(rankingCategorySlug(requested, CIRCUITO_FIRST_YEAR)))
      : undefined
  return found ?? categories[0] ?? null
}

export interface RankingColumn {
  id: string
  month: string // "Enero"; en el Ranking, que cruza dos años, "Ene 2027"
  name: string
  isGrandSlam: boolean
}

export interface RankingAmericano {
  id: string
  points: number
  detail: string // "26 mar · Campeón"
  counts: boolean // false: quedó afuera por el tope
}

export interface RankingRow {
  id: string
  name: string
  links?: NameLinks
  longestWordEm: number
  position: number
  // Según el puesto y no según la fila: dos jugadores empatados se ven iguales.
  band: "first" | "top" | "rest"
  tournaments: number
  points: number
  breakdown: (number | null)[] // uno por columna; null = no sumó en ese torneo
  americanos: RankingAmericano[] // los de esta tabla, de más a menos puntos; vacío si no jugó ninguno
}

export interface RankingTable {
  columns: RankingColumn[]
  rows: RankingRow[]
  sharedLead: boolean // más de un jugador en el puesto 1
  // Línea de los 8 del Final Master, solo en la Carrera.
  cut: {
    afterRow: number // cuántas filas quedan arriba
    // Puesto en el que empatan más jugadores que lugares: no se da por
    // clasificado a ninguno (OQ-75) y la línea va debajo de todos.
    tiedPosition: number | null
  } | null
}

export function buildRankingTable(ranking: TwelveMonthRanking): RankingTable {
  const columns = ranking.tournaments.map((t) => column(t, `${MONTH_NAMES[t.month - 1].slice(0, 3)} ${t.year}`))
  return { ...table(ranking.entries, columns), cut: null }
}

export function buildRaceTable(race: AnnualRanking): RankingTable {
  const { tiedAtCut } = masterQualifiers(race.entries)
  // El mismo puesto compartido que en el Ranking.
  const entries: (AnnualRankingEntry & { position: number })[] = []
  for (const [i, entry] of race.entries.entries()) {
    const previous = entries[i - 1]
    entries.push({ ...entry, position: previous && sameLevel(previous, entry) ? previous.position : i + 1 })
  }
  const tiedPosition = entries.find((e) => e.playerId === tiedAtCut[0]?.playerId)?.position ?? null
  const columns = race.tournaments.map((t) => column(t, MONTH_NAMES[t.month - 1]))
  return {
    ...table(entries, columns),
    cut: {
      afterRow: tiedPosition ? tiedPosition - 1 + tiedAtCut.length : Math.min(MASTER_QUALIFIERS, entries.length),
      tiedPosition,
    },
  }
}

const column = (t: { editionId: string; name: string; month: number }, month: string): RankingColumn => ({
  id: t.editionId,
  month,
  name: t.name,
  isGrandSlam: isGrandSlamMonth(t.month),
})

function table(
  entries: readonly (AnnualRankingEntry & { position: number })[],
  columns: RankingColumn[],
): Omit<RankingTable, "cut"> {
  return {
    columns,
    sharedLead: entries[1]?.position === 1,
    rows: entries.map((e) => ({
      id: e.playerId,
      name: e.playerName,
      longestWordEm: Math.max(...e.playerName.split(/\s+/).map(displayWidthEm)),
      position: e.position,
      band: e.position === 1 ? "first" : e.position <= MASTER_QUALIFIERS ? "top" : "rest",
      tournaments: e.tournamentsPlayed,
      points: e.points,
      breakdown: columns.map((c) => e.pointsByEdition[c.id] ?? null),
      americanos: (e.americanos ?? []).map(americano),
    })),
  }
}

function americano({ americanoId, date, step, points, counts }: PlayerAmericano): RankingAmericano {
  const { day, month } = dateParts(date)
  const { name } = AMERICANO_STEPS.find((s) => s.id === step)!
  return { id: americanoId, points, counts, detail: `${day} ${month.slice(0, 3)} · ${name}` }
}
