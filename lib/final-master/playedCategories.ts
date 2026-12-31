// Con qué categorías se crea un Master (S8). Hasta 2026, las 10 fijas de ese Final Master.
// Desde 2027, todas las que se jugaron en el año: las que tienen al menos un resultado en
// un torneo mensual. Conservan el slug del Circuito, del que sale la Carrera.

import { fixedCategoriesForYear, orderRankedCategories, type RankedCategory } from "@/lib/circuito/fixedCategories"
import { usesRules2027 } from "@/lib/circuito/season"
import { FINAL_MASTER_CATEGORIES, type FinalMasterCategoryDef } from "./categories"

export interface MasterCategoryDef extends FinalMasterCategoryDef {
  order: number // fijo por nivel: agregar una categoría después no corre a las otras
}

/** Las categorías de los torneos del año que tienen algún resultado, sin repetir y en orden. */
export function playedCategories(
  loaded: readonly (RankedCategory & { id: string })[],
  withResults: ReadonlySet<string>,
  year: number,
): RankedCategory[] {
  const bySlug = new Map(
    loaded.filter((c) => withResults.has(c.id)).map(({ name, slug, type }) => [slug, { name, slug, type }] as const),
  )
  return orderRankedCategories([...bySlug.values()], year)
}

// "Caballeros Primera" + single → "Single Caballeros Primera", como en 2026.
function masterCategoryName({ name, type }: RankedCategory): string {
  if (type === "single") return `Single ${name}`
  return name.startsWith("Doble") ? name : `Doble ${name}`
}

/** `played` no se usa hasta 2026. */
export function masterCategories(year: number, played: readonly RankedCategory[]): MasterCategoryDef[] {
  if (!usesRules2027(year)) return FINAL_MASTER_CATEGORIES.map((def, i) => ({ ...def, order: i + 1 }))
  const fixed = fixedCategoriesForYear(year).map((c) => c.slug)
  let added = fixed.length
  return played.map((category) => {
    const level = fixed.indexOf(category.slug)
    return {
      name: masterCategoryName(category),
      rankingSlug: category.slug,
      type: category.type === "single" ? "single" : "double",
      order: level >= 0 ? level + 1 : ++added,
    }
  })
}
