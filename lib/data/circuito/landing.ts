import type { LandingCategoryInput } from "@/lib/circuito/tournamentLanding"
import { getCircuitoCategoriesForEdition } from "./categories"
import { getCircuitoMatches } from "./matches"
import { getCircuitoParticipants, getParticipantShownNames } from "./participants"
import type { CircuitoCategoryRow } from "./types"

async function loadCategory(category: CircuitoCategoryRow): Promise<LandingCategoryInput> {
  const [participants, matches] = await Promise.all([
    getCircuitoParticipants(category.id),
    getCircuitoMatches(category.id),
  ])
  return {
    name: category.name,
    slug: category.slug,
    type: category.type,
    drawSize: category.draw_size,
    participants,
    matches,
    shownNames: await getParticipantShownNames(participants, category.type),
  }
}

/** Categorías de una edición con inscriptos y partidos, para buildTournamentLanding. */
export async function getLandingCategories(editionId: string): Promise<LandingCategoryInput[]> {
  const rows = await getCircuitoCategoriesForEdition(editionId)
  return Promise.all(rows.filter((c) => c.draw_size).map(loadCategory))
}
