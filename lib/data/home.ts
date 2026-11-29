import { getAllTournaments } from "@/lib/data/tournaments"
import { getCategoriesForTournament } from "@/lib/data/categories"
import { getRoundsWithSeries } from "@/lib/data/series"
import { getCircuitoEditions } from "@/lib/data/circuito/editions"
import { getCircuitoCategoriesForEdition } from "@/lib/data/circuito/categories"
import { getInterparqueMatches, getInterparquePlayers, getLatestInterparqueEdition } from "@/lib/data/interparque"
import { getCurrentFinalMasterEdition } from "@/lib/data/final-master"
import {
  buildFinalMasterEnJuego,
  buildInterparqueEnJuego,
  buildLigaEnJuego,
  countPlayedCategories,
  pickCircuitoEditionsForBoard,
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

  // Interparque: la última edición; sin ediciones, el tablero muestra ceros.
  const [players, matches] = interparqueEdition
    ? await Promise.all([getInterparquePlayers(interparqueEdition.id), getInterparqueMatches(interparqueEdition.id)])
    : [[], []]

  const active = tournaments.find((t) => t.status === "active")
  const activeRounds = active
    ? await Promise.all((await getCategoriesForTournament(active.id)).map((c) => getRoundsWithSeries(c.id)))
    : []

  const finalMaster = buildFinalMasterEnJuego(finalMasterEdition)
  const circuito = await Promise.all(
    pickCircuitoEditionsForBoard(editions, finalMaster !== null).map(async (edition) => ({
      title: edition.name,
      slug: edition.slug,
      categories: countPlayedCategories(await getCircuitoCategoriesForEdition(edition.id)),
    })),
  )

  return {
    liga: buildLigaEnJuego(tournaments, activeRounds),
    circuito,
    finalMaster,
    interparque: buildInterparqueEnJuego(players, matches),
  }
}
