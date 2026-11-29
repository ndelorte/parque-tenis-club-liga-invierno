import { getAllTournaments } from "@/lib/data/tournaments"
import { getCategoriesForTournament } from "@/lib/data/categories"
import { getRoundsWithSeries } from "@/lib/data/series"
import { getCircuitoEditions } from "@/lib/data/circuito/editions"
import { getCircuitoCategoriesForEdition } from "@/lib/data/circuito/categories"
import { getInterparqueMatches, getInterparquePlayers, getLatestInterparqueEdition } from "@/lib/data/interparque"
import { getCurrentFinalMasterEdition, getFinalMasterCategorySummaries } from "@/lib/data/final-master"
import {
  buildFinalMasterEnJuego,
  buildInterparqueEnJuego,
  buildLigaEnJuego,
  countPlayedCategories,
  pickCircuitoEditions,
  type CircuitoEnJuego,
  type FinalMasterEnJuego,
  type InterparqueEnJuego,
  type LigaEnJuego,
} from "@/lib/home/enJuego"

export type EnJuego = {
  liga: LigaEnJuego | null
  circuito: CircuitoEnJuego[]
  finalMaster: FinalMasterEnJuego | null
  interparque: InterparqueEnJuego
}

// Datos del tablero "En juego" de la home. Solo lecturas existentes.
export async function getEnJuego(): Promise<EnJuego> {
  const [tournaments, editions, interparqueEdition, finalMasterEdition] = await Promise.all([
    getAllTournaments(),
    getCircuitoEditions(),
    getLatestInterparqueEdition(),
    getCurrentFinalMasterEdition(),
  ])
  // Solo se leen las categorías del Final Master si está en juego.
  const finalMasterSummaries =
    finalMasterEdition?.status === "active" ? await getFinalMasterCategorySummaries(finalMasterEdition.id) : []
  // Interparque: la última edición; sin ediciones, el tablero muestra ceros.
  const [players, matches] = interparqueEdition
    ? await Promise.all([getInterparquePlayers(interparqueEdition.id), getInterparqueMatches(interparqueEdition.id)])
    : [[], []]

  const active = tournaments.find((t) => t.status === "active")
  const activeRounds = active
    ? await Promise.all((await getCategoriesForTournament(active.id)).map((c) => getRoundsWithSeries(c.id)))
    : []

  const circuito = await Promise.all(
    pickCircuitoEditions(editions).map(async (edition) => ({
      title: edition.name,
      slug: edition.slug,
      categories: countPlayedCategories(await getCircuitoCategoriesForEdition(edition.id)),
    })),
  )

  return {
    liga: buildLigaEnJuego(tournaments, activeRounds),
    circuito,
    finalMaster: buildFinalMasterEnJuego(finalMasterEdition, finalMasterSummaries),
    interparque: buildInterparqueEnJuego(players, matches),
  }
}
