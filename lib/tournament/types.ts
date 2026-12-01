import type { PlacementMode, PlayoffFormat } from "@/lib/playoffs/types";
export interface TournamentRules {
  courtsPerSeries: number;
  courtsToWinSeries: number;
  pointsForWin: number;
  pointsForLoss: number;
  pointsForWalkover: number;
  walkoverCourtsWon: number;
  walkoverSetsWon: number;
  walkoverGamesWon: number;
}

export const DEFAULT_RULES: TournamentRules = {
  courtsPerSeries: 3,
  courtsToWinSeries: 2,
  pointsForWin: 2,
  pointsForLoss: 1,
  pointsForWalkover: 0,
  walkoverCourtsWon: 3,
  walkoverSetsWon: 6,
  walkoverGamesWon: 36,
};

export type SeriesStatus =
  | "scheduled"
  | "rescheduled"
  | "in_progress"
  | "completed"
  | "walkover"
  | "cancelled";

export type Phase = "regular" | "quarterfinal" | "semifinal" | "final" | "third_place" | "placement";

export type RoundStatus = "scheduled" | "completed" | "cancelled";

export interface Tournament {
  id: string;
  name: string;
  slug: string;
  season: number;
  status: "active" | "finished" | "upcoming";
  description?: string;
  start_date?: string;
  end_date?: string;
  /** Inscripción online abierta (la edición también tiene que no estar finalizada). */
  registration_open?: boolean;
  /** Último día para inscribirse (YYYY-MM-DD, inclusive). */
  registration_deadline?: string;
  registration_min_players?: number;
  registration_max_players?: number;
}

export interface Category {
  id: string;
  tournament_id: string;
  name: string;
  slug: string;
  phase_format: string;
  regular_phase_type: string;
  teams_count: number;
  sort_order: number;
  direct_semifinalists_count?: number;
  quarterfinals_enabled?: boolean;
  // Podio cargado a mano (Sprint L7) — fallback cuando no hay serie "final"/
  // "third_place" digitalizada (ediciones históricas sin fixture completo).
  manual_champion_name?: string;
  manual_runner_up_name?: string;
  manual_third_place_name?: string;
  // Formato de la fase final elegido en el panel (migración 021). Sin
  // elegir, cuartos con 5 o 6 equipos según la cantidad.
  playoff_format?: PlayoffFormat;
  placement_mode?: PlacementMode;
}

export interface Team {
  id: string;
  category_id: string;
  name: string;
  slug: string;
  captain_name?: string;
  active: boolean;
}

export interface Player {
  id: string;
  first_name: string;
  last_name: string;
  display_name: string;
  active: boolean;
}

export interface TeamPlayer {
  id: string;
  team_id: string;
  player_id: string;
  is_captain: boolean;
  active: boolean;
  player?: Player;
}

export interface Round {
  id: string;
  category_id: string;
  phase: Phase;
  round_number: number;
  name: string;
  scheduled_date?: string;
  status: RoundStatus;
}

export interface Series {
  id: string;
  round_id: string;
  category_id: string;
  home_team_id: string;
  away_team_id: string;
  scheduled_date?: string;
  scheduled_time?: string;
  original_scheduled_date?: string;
  original_scheduled_time?: string;
  rescheduled_reason?: string;
  status: SeriesStatus;
  is_general_walkover: boolean;
  walkover_winner_team_id?: string;
  winner_team_id?: string;
  home_courts_won?: number;
  away_courts_won?: number;
  notes?: string;
  home_team?: Team;
  away_team?: Team;
  round?: Round;
  court_matches?: CourtMatch[];
}

export interface CourtMatch {
  id: string;
  series_id: string;
  court_number: 1 | 2 | 3;
  home_player_1_id?: string;
  home_player_2_id?: string;
  away_player_1_id?: string;
  away_player_2_id?: string;
  score?: string;
  winner_team_id?: string;
  is_court_walkover: boolean;
  home_sets_won?: number;
  away_sets_won?: number;
  home_games_won?: number;
  away_games_won?: number;
  home_player_1?: Player;
  home_player_2?: Player;
  away_player_1?: Player;
  away_player_2?: Player;
}

export interface StandingsRow {
  team_id: string;
  team: Team;
  played: number;
  won: number;
  lost: number;
  points: number;
  courts_won: number;
  courts_lost: number;
  courts_diff: number;
  sets_won: number;
  sets_lost: number;
  sets_diff: number;
  games_won: number;
  games_lost: number;
  games_diff: number;
  position: number;
}

export interface SeriesWithDetails extends Series {
  home_team: Team;
  away_team: Team;
  round: Round;
  court_matches: CourtMatch[];
}
