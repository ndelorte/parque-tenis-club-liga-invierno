// COR-07: título y logo de la planilla PDF según la temporada del torneo. Antes
// decía siempre "LIGA DE INVIERNO", con el logo de invierno y "Liga de Invierno
// 2026" en el pie, también en las series de la Liga de Verano.
import { getSeasonTheme } from "@/components/liga/season-theme"
import { formatTournamentTitle } from "@/lib/tournament/formatTournamentTitle"

export type MatchSheetTournament = { name: string; slug: string; season: number }

export interface MatchSheetBranding {
  /** Ej. "Liga de Verano 26/27". */
  title: string
  /** Nombre del archivo del logo dentro de public/images, o null si no hay. */
  logoFile: string | null
}

export function getMatchSheetBranding(tournament: MatchSheetTournament | null | undefined): MatchSheetBranding {
  if (!tournament) return { title: "Liga Parque Tenis Club", logoFile: null }
  const logo = getSeasonTheme(tournament).logo // "/images/logoligaverano.png"
  return {
    title: formatTournamentTitle(tournament),
    logoFile: logo ? (logo.split("/").pop() ?? null) : null,
  }
}
