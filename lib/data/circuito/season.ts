import {
  activeTournaments,
  buildCircuitTournaments,
  masterCategoryRound,
  masterChampions,
  type CircuitTournament,
  type YearMonth,
} from "@/lib/circuito/seasonTournaments"
import type { CategoryRound } from "@/lib/circuito/categoryRound"
import { buildTournamentLanding, type LandingChampion } from "@/lib/circuito/tournamentLanding"
import { getCurrentFinalMasterEdition } from "@/lib/data/final-master"
import { getMmCategoriesForPublic, getMmEditions } from "@/lib/data/mid-master"
import type { DbMmEdition } from "@/lib/data/mid-master/types"
import { getCircuitoEditions, withLandingStatus } from "./editions"
import { getLandingCategories } from "./landing"
import type { CircuitoEditionRow } from "./types"

export interface CircuitoSeason {
  tournaments: CircuitTournament[]
  editions: CircuitoEditionRow[] // con el mismo estado que muestra la landing de cada uno
  masters: DbMmEdition[]
  finalMaster: DbMmEdition | null
  active: { tournament: CircuitTournament; rounds: CategoryRound[] }[]
}

/** Todos los torneos del Circuito y, de los que están en juego, la ronda de cada categoría. */
export async function getCircuitoSeason(now: YearMonth): Promise<CircuitoSeason> {
  const [rows, masters, finalMaster] = await Promise.all([
    getCircuitoEditions().then(withLandingStatus),
    getMmEditions(),
    getCurrentFinalMasterEdition(),
  ])
  const landings = new Map(
    await Promise.all(
      rows
        .filter((e) => e.status === "active")
        .map(async (e) => [e.id, buildTournamentLanding(e, await getLandingCategories(e.id))] as const),
    ),
  )
  const editions = rows.map((e) => ({ ...e, status: landings.get(e.id)?.status ?? e.status }))

  // Los Master de años futuros son ediciones de prueba, salvo el elegido con
  // FINAL_MASTER_YEAR: el mismo criterio que el menú y la home.
  const shown = masters.filter((m) => m.year <= now.year || m.id === finalMaster?.id)
  const tournaments = buildCircuitTournaments(editions, shown, now)
  const active = await Promise.all(
    activeTournaments(tournaments).map(async (tournament) => ({
      tournament,
      rounds:
        landings.get(tournament.id)?.rows.map((r) => r.round) ??
        (await getMmCategoriesForPublic(tournament.id)).map(masterCategoryRound),
    })),
  )
  return { tournaments, editions, masters, finalMaster, active }
}

/** Campeones de un torneo terminado y la base de los links a sus cuadros. */
export async function getTournamentChampions(
  tournament: CircuitTournament,
  editions: readonly CircuitoEditionRow[],
): Promise<{ champions: LandingChampion[]; base: string }> {
  if (tournament.kind !== "monthly") {
    const categories = await getMmCategoriesForPublic(tournament.id)
    return { champions: masterChampions(categories), base: `${tournament.href}/categorias` }
  }
  const edition = editions.find((e) => e.id === tournament.id)
  if (!edition) return { champions: [], base: "" }
  const { champions } = buildTournamentLanding(edition, await getLandingCategories(edition.id))
  return { champions, base: tournament.href ?? "" }
}
