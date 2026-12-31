import { masterDatedMatches, monthlyDatedMatches, storyDays, type StoryDay } from "@/lib/circuito/dayStory"
import type { EditionStatus } from "@/lib/circuito/editionStatus"
import { orderRankedCategories } from "@/lib/circuito/fixedCategories"
import { CIRCUITO_FORMAT_SPEC } from "@/lib/circuito/formatSpec"
import { selectDrawRule } from "@/lib/circuito/generateBracket"
import type { Venue } from "@/lib/circuito/venues"
import { getMmCategoriesForPublic } from "@/lib/data/mid-master"
import type { DbMmEdition } from "@/lib/data/mid-master/types"
import { getParticipantShownNames, getParticipantsOfCategories } from "./participants"
import type { CircuitoCategoryRow, CircuitoMatchRow } from "./types"
import { getPublicVenues, readMatches } from "./venues"
import { mayHaveTies, readTieChoices } from "./zoneTies"

// Lecturas del cronograma del día (H9), para el panel. Una falla se lanza: la imagen no puede
// salir incompleta sin aviso. Solo las sedes pueden faltar (`venues: null`), y la imagen sale
// sin ellas, como la web. Al navegador va StoryDay, que de cada persona solo tiene el nombre.

export interface DayStoryRead {
  days: StoryDay[] // también los que no tienen ninguno confirmado
  venuesKnown: boolean
}

const result = (matches: Parameters<typeof storyDays>[0], venues: readonly Venue[] | null): DayStoryRead => ({
  days: storyDays(matches),
  venuesKnown: venues !== null,
})

export async function getMonthlyDayStory(
  edition: { month: number; year: number; status: EditionStatus },
  categories: readonly CircuitoCategoryRow[],
): Promise<DayStoryRead> {
  const drawn = categories.filter((c) => c.draw_size && selectDrawRule(c.draw_size, CIRCUITO_FORMAT_SPEC))
  const ids = drawn.map((c) => c.id)
  const withTies = drawn.filter((c) => mayHaveTies(edition.year, c.draw_size)).map((c) => c.id)
  const [matches, participants, tieChoicesOf, venues] = await Promise.all([
    readMatches<CircuitoMatchRow>("circuito_matches", ids),
    getParticipantsOfCategories(ids),
    readTieChoices("category_id", withTies),
    getPublicVenues(),
  ])
  const perCategory = await Promise.all(
    orderRankedCategories(drawn, edition.year).map(async (category) => {
      const entrants = participants.filter((p) => p.category_id === category.id)
      return monthlyDatedMatches(edition, category, {
        drawSize: category.draw_size!,
        participants: entrants,
        shownNames: await getParticipantShownNames(entrants, category.type),
        matches: matches.filter((m) => m.category_id === category.id),
        tieChoices: tieChoicesOf(category.id),
        venues,
      })
    }),
  )
  return result(perCategory.flat(), venues)
}

/** El Mid Master o el Final Master, también en borrador. */
export async function getMasterDayStory(edition: DbMmEdition): Promise<DayStoryRead> {
  const [categories, venues] = await Promise.all([getMmCategoriesForPublic(edition, { strict: true }), getPublicVenues()])
  return result(categories.flatMap((c) => masterDatedMatches(edition, c, venues)), venues)
}
