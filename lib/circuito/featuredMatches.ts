// "Partidos destacados" de la landing de un torneo:
//
// - Partidos sin jugar de semifinal en adelante, de todas las categorías y sin
//   tope. Finales y semifinales conviven: cada uno lleva su propia ronda.
// - Si ninguna categoría llegó a semifinales: solo el próximo partido del
//   preclasificado 1 de cada categoría, con la etiqueta "Primer preclasificado".
// - Un partido entra solo si se conoce al menos un jugador.
// - Sin ninguno devuelve una lista vacía y la sección no se muestra.
//
// Salen en el orden fijo de categorías, nunca por ronda. Solo cuenta el cuadro
// principal (OQ-72).

import { categoryProgress, isPlayable, type CategoryMatchRow, type CategoryRound } from "./categoryRound"
import { orderRankedCategories, type RankedCategory } from "./fixedCategories"
import { toConfirmIds, type MaybeToConfirm } from "./toConfirm"
import type { ZoneTieChoice } from "./zoneTable"

export const TOP_SEED_LABEL = "Primer preclasificado"

export interface FeaturedMatchRow extends CategoryMatchRow {
  scheduled_date: string | null
  scheduled_time: string | null
}

export interface FeaturedCategoryInput extends RankedCategory {
  drawSize: number | null
  participants: readonly (MaybeToConfirm & { id: string; seed: number | null })[]
  matches: readonly FeaturedMatchRow[]
  tieChoices: readonly ZoneTieChoice[]
}

export interface FeaturedMatch<C extends FeaturedCategoryInput = FeaturedCategoryInput> {
  category: C
  match: C["matches"][number]
  round: CategoryRound // la ronda del partido, no la de la categoría
  label: string // lo que se muestra: su ronda o "Primer preclasificado"
}

export function selectFeaturedMatches<C extends FeaturedCategoryInput>(
  categories: readonly C[],
  year: number,
): FeaturedMatch<C>[] {
  const prepared = orderRankedCategories(categories, year).map((category) => {
    // "A confirmar" reserva un lugar pero no es un jugador conocido.
    const toConfirm = toConfirmIds(category.participants)
    const isKnown = (id: string | null) => id !== null && !toConfirm.has(id)
    const progress = categoryProgress<C["matches"][number]>({
      year,
      drawSize: category.drawSize,
      matches: category.matches,
      tieChoices: category.tieChoices,
    })
    const valid = progress.matches
      // Con "Empate, a definir" valen los de zona y los cruces que ya tienen a los dos.
      .filter(
        (s) =>
          !progress.waitingForZone ||
          s.round.kind === "zones" ||
          (s.match.participant_a_id !== null && s.match.participant_b_id !== null),
      )
      .filter((s) => isPlayable(s.match) && (isKnown(s.match.participant_a_id) || isKnown(s.match.participant_b_id)))
      .sort((a, b) => a.match.round_number - b.match.round_number || a.match.position - b.match.position)
    return { category, matches: valid }
  })

  const isLateRound = (round: CategoryRound) => round.kind === "elimination" && round.roundsToFinal <= 1
  const anyReachedSemifinals = prepared.some((c) => c.matches.some((s) => isLateRound(s.round)))

  return prepared.flatMap(({ category, matches }) => {
    const pending = matches.filter((s) => !s.match.winner_id)
    if (anyReachedSemifinals) {
      return pending.filter((s) => isLateRound(s.round)).map((s) => ({ category, ...s, label: s.round.label }))
    }
    const topSeed = category.participants.find((p) => p.seed === 1)?.id
    if (!topSeed) return []
    const [next] = pending
      .filter((s) => s.match.participant_a_id === topSeed || s.match.participant_b_id === topSeed)
      .sort((a, b) => bySchedule(a.match, b.match))
    return next ? [{ category, ...next, label: TOP_SEED_LABEL }] : []
  })
}

// En una zona el preclasificado 1 puede tener varios partidos pendientes: el
// próximo es el que tiene fecha más cercana y, sin fechas, el primero en el
// orden del cuadro (OQ-72).
function bySchedule(a: FeaturedMatchRow, b: FeaturedMatchRow): number {
  const key = (m: FeaturedMatchRow) => (m.scheduled_date ? `${m.scheduled_date} ${m.scheduled_time ?? "99"}` : "9999")
  return key(a).localeCompare(key(b))
}
