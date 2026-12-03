import type { Team } from "@/lib/tournament/types"

// Forma del cuadro: cuántos equipos entran.
export type BracketFormat = "two_team" | "four_team" | "five_team" | "six_team" | "seven_team" | "eight_team"

// Lo que el organizador elige por categoría (categories.playoff_format,
// migración 021). Sin elegir (null) vale el comportamiento histórico:
// cuartos con 5 o 6 equipos según cuántos haya, sin partidos por puesto.
export const PLAYOFF_FORMATS = ["final", "semifinal", "quarterfinal_5", "quarterfinal_6", "quarterfinal_7", "quarterfinal_8"] as const
export type PlayoffFormat = (typeof PLAYOFF_FORMATS)[number]

// Qué juegan los equipos que quedan fuera del cuadro cuando son impares:
// "pairs" = de a dos y el último queda sin partido; "triangular" = los
// últimos tres juegan todos contra todos.
export const PLACEMENT_MODES = ["pairs", "triangular"] as const
export type PlacementMode = (typeof PLACEMENT_MODES)[number]

export type PlayoffSlot = {
  seed: number
  team: Team
}

export type QuarterFinalMatchup = {
  matchNumber: 1 | 2 | 3 | 4
  home: PlayoffSlot
  away: PlayoffSlot
  seriesId?: string
  scheduledDate?: string
  scheduledTime?: string
  status: "pending" | "scheduled" | "completed" | "walkover"
  winnerTeamId?: string
}

// Un lado de una semifinal: un equipo que ya está, o el ganador de un cuarto.
export type SemifinalSide =
  | { kind: "team"; slot: PlayoffSlot }
  | { kind: "quarterfinal"; matchNumber: 1 | 2 | 3 | 4 }

export type SemifinalMatchup = {
  matchNumber: 1 | 2
  home: SemifinalSide
  away: SemifinalSide
}

// Partidos por puesto entre equipos que no entran al cuadro. Dos equipos =
// un partido; tres = triangular (tres partidos).
export type PlacementGroup = {
  fromPosition: number
  label: string
  teams: PlayoffSlot[]
  matches: { home: PlayoffSlot; away: PlayoffSlot }[]
}

export type ProvisionalBracket = {
  format: BracketFormat
  byes: PlayoffSlot[]
  quarterfinals: QuarterFinalMatchup[]
  semifinals: SemifinalMatchup[]
  // Solo en "final directa": 1.º vs 2.º y, si hay, 3.º vs 4.º por el tercer puesto.
  directFinal?: { home: PlayoffSlot; away: PlayoffSlot }
  directThirdPlace?: { home: PlayoffSlot; away: PlayoffSlot }
  placements: PlacementGroup[]
}
