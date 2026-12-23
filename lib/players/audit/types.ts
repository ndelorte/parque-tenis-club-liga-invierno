// Filas que lee la auditoría de datos de jugadores (scripts/audit-player-data.ts).
// Solo las columnas que usa el análisis.

export interface PlayerRow {
  id: string
  display_name: string
  active: boolean
}

export interface CircuitoEditionRow {
  id: string
  name: string
  year: number
  month: number
}

export interface CircuitoCategoryRow {
  id: string
  edition_id: string
  name: string
  type: string
  sort_order: number
}

export interface CircuitoParticipantRow {
  id: string
  category_id: string
  player_id: string | null
  player_2_id: string | null
  display_name: string
  seed: number | null
}

export interface CircuitoMatchRow {
  id: string
  category_id: string
  bracket: "main" | "repechaje"
  round_number: number
  position: number
  zone: "A" | "B" | null
  participant_a_id: string | null
  participant_b_id: string | null
  score: string | null
  winner_id: string | null
  is_walkover: boolean
  scheduled_date: string | null
}

export interface MmEditionRow {
  id: string
  slug: string
  name: string
  year: number
}

export interface MmCategoryRow {
  id: string
  edition_id: string
  name: string
  type: string
}

export interface MmParticipantRow {
  id: string
  category_id: string
  name: string
  player_id?: string | null
  player_2_id?: string | null
}

export interface MmMatchRow {
  id: string
  category_id: string
  participant_1_id: string | null
  participant_2_id: string | null
  winner_participant_id: string | null
  score: string | null
}

export interface InterparqueEditionRow {
  id: string
  number: number
}

export interface InterparquePlayerRow {
  id: string
  edition_id: string
  first_name: string
  last_name: string
}

export interface InterparqueMatchRow {
  id: string
  player_a_id: string
  player_b_id: string
  winner_player_id: string | null
  score: string | null
}

export interface TournamentRow {
  id: string
  name: string
  season: number
}

export interface LigaCategoryRow {
  id: string
  tournament_id: string
}

export interface SeriesRow {
  id: string
  category_id: string
}

export interface CourtMatchRow {
  id: string
  series_id: string
  home_player_1_id: string | null
  home_player_2_id: string | null
  away_player_1_id: string | null
  away_player_2_id: string | null
  score: string | null
  winner_team_id: string | null
  is_court_walkover: boolean
}

// Resultado de leer una tabla: las filas, o el motivo por el que no se pudo.
export type TableRead<T> = { rows: T[]; error: null } | { rows: null; error: string }

export interface AuditData {
  players: TableRead<PlayerRow>
  circuitoEditions: TableRead<CircuitoEditionRow>
  circuitoCategories: TableRead<CircuitoCategoryRow>
  circuitoParticipants: TableRead<CircuitoParticipantRow>
  circuitoMatches: TableRead<CircuitoMatchRow>
  mmEditions: TableRead<MmEditionRow>
  mmCategories: TableRead<MmCategoryRow>
  mmParticipants: TableRead<MmParticipantRow>
  mmMatches: TableRead<MmMatchRow>
  interparqueEditions: TableRead<InterparqueEditionRow>
  interparquePlayers: TableRead<InterparquePlayerRow>
  interparqueMatches: TableRead<InterparqueMatchRow>
  tournaments: TableRead<TournamentRow>
  categories: TableRead<LigaCategoryRow>
  series: TableRead<SeriesRow>
  courtMatches: TableRead<CourtMatchRow>
}

// Partidos "calculables" para el cara a cara sobre el total de una competencia.
export interface Calculable {
  calculable: number
  total: number
}
