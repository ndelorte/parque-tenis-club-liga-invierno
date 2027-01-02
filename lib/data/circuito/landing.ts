import { CIRCUITO_FIRST_YEAR } from "@/lib/circuito/rankingYear"
import type { LandingCategoryInput } from "@/lib/circuito/tournamentLanding"
import { getProfileDirectory } from "@/lib/data/players/directory"
import { withProfiles } from "@/lib/players/profiles/links"
import { getCircuitoCategoriesForEdition } from "./categories"
import { getCircuitoMatches } from "./matches"
import { getCircuitoParticipants, getParticipantShownNames } from "./participants"
import type { CircuitoCategoryRow, CircuitoEditionRow } from "./types"
import { mayHaveTies, readTieChoices } from "./zoneTies"

async function loadCategory(category: CircuitoCategoryRow): Promise<Omit<LandingCategoryInput, "tieChoices">> {
  const [participants, matches, directory] = await Promise.all([
    getCircuitoParticipants(category.id),
    getCircuitoMatches(category.id),
    getProfileDirectory(),
  ])
  return {
    name: category.name,
    slug: category.slug,
    type: category.type,
    drawSize: category.draw_size,
    participants: withProfiles(participants, directory, category.type === "dobles"),
    matches,
    shownNames: await getParticipantShownNames(participants, category.type),
  }
}

/** Categorías de una edición con inscriptos y partidos, para buildTournamentLanding. */
export async function getLandingCategories({
  id,
  year,
}: Pick<CircuitoEditionRow, "id" | "year">): Promise<LandingCategoryInput[]> {
  // Antes de 2026 (importados) puede haber dos zonas sin draw_size: se ven por sus partidos.
  const drawn = (await getCircuitoCategoriesForEdition(id)).filter((c) => c.draw_size || year < CIRCUITO_FIRST_YEAR)
  const [loaded, tieChoicesOf] = await Promise.all([
    Promise.all(drawn.map(loadCategory)),
    readTieChoices("category_id", drawn.filter((c) => mayHaveTies(year, c.draw_size)).map((c) => c.id)),
  ])
  return loaded.map((category, i) => ({ ...category, tieChoices: tieChoicesOf(drawn[i].id) }))
}
