import type { CoinConcept, CoinReason } from "@/lib/parque-coin/types"

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  public: {
    Tables: {
      tournaments: {
        Row: {
          id: string
          name: string
          slug: string
          season: number
          status: "active" | "finished" | "upcoming"
          description: string | null
          start_date: string | null
          end_date: string | null
          registration_open: boolean
          registration_deadline: string | null
          registration_min_players: number | null
          registration_max_players: number | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          name: string
          slug: string
          season: number
          status?: "active" | "finished" | "upcoming"
          description?: string | null
          start_date?: string | null
          end_date?: string | null
          registration_open?: boolean
          registration_deadline?: string | null
          registration_min_players?: number | null
          registration_max_players?: number | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          name?: string
          slug?: string
          season?: number
          status?: "active" | "finished" | "upcoming"
          description?: string | null
          start_date?: string | null
          end_date?: string | null
          registration_open?: boolean
          registration_deadline?: string | null
          registration_min_players?: number | null
          registration_max_players?: number | null
          updated_at?: string
        }
      }
      categories: {
        Row: {
          id: string
          tournament_id: string
          name: string
          slug: string
          phase_format: string
          regular_phase_type: string
          teams_count: number
          direct_semifinalists_count: number | null
          quarterfinals_enabled: boolean
          sort_order: number
          manual_champion_name: string | null
          manual_runner_up_name: string | null
          manual_third_place_name: string | null
          playoff_format?: string | null
          placement_mode?: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          tournament_id: string
          name: string
          slug: string
          phase_format?: string
          regular_phase_type?: string
          teams_count: number
          direct_semifinalists_count?: number | null
          quarterfinals_enabled?: boolean
          sort_order?: number
          manual_champion_name?: string | null
          manual_runner_up_name?: string | null
          manual_third_place_name?: string | null
          playoff_format?: string | null
          placement_mode?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          tournament_id?: string
          name?: string
          slug?: string
          phase_format?: string
          regular_phase_type?: string
          teams_count?: number
          direct_semifinalists_count?: number | null
          quarterfinals_enabled?: boolean
          sort_order?: number
          manual_champion_name?: string | null
          manual_runner_up_name?: string | null
          manual_third_place_name?: string | null
          playoff_format?: string | null
          placement_mode?: string | null
          updated_at?: string
        }
      }
      teams: {
        Row: {
          id: string
          category_id: string
          name: string
          slug: string
          captain_name: string | null
          notes: string | null
          active: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          category_id: string
          name: string
          slug: string
          captain_name?: string | null
          notes?: string | null
          active?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          category_id?: string
          name?: string
          slug?: string
          captain_name?: string | null
          notes?: string | null
          active?: boolean
          updated_at?: string
        }
      }
      team_medals: {
        Row: {
          id: string
          team_id: string
          source_category_id: string
          place: number
          created_at: string
        }
        Insert: {
          id?: string
          team_id: string
          source_category_id: string
          place: number
          created_at?: string
        }
        Update: {
          id?: string
          team_id?: string
          source_category_id?: string
          place?: number
        }
      }
      playoff_slot_schedules: {
        Row: {
          id: string
          category_id: string
          phase: "quarterfinal" | "semifinal" | "final" | "third_place"
          match_number: number
          scheduled_date: string | null
          scheduled_time: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          category_id: string
          phase: "quarterfinal" | "semifinal" | "final" | "third_place"
          match_number: number
          scheduled_date?: string | null
          scheduled_time?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          category_id?: string
          phase?: "quarterfinal" | "semifinal" | "final" | "third_place"
          match_number?: number
          scheduled_date?: string | null
          scheduled_time?: string | null
          updated_at?: string
        }
      }
      players: {
        Row: {
          id: string
          first_name: string
          last_name: string
          display_name: string
          slug: string // migración 024
          active: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          first_name: string
          last_name: string
          display_name: string
          slug?: string // lo completa el trigger
          active?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          first_name?: string
          last_name?: string
          display_name?: string
          slug?: string
          active?: boolean
          updated_at?: string
        }
      }
      player_redirects: {
        Row: {
          old_player_id: string
          new_player_id: string
          old_slug: string | null
          created_at: string
        }
        Insert: {
          old_player_id: string
          new_player_id: string
          old_slug?: string | null
          created_at?: string
        }
        Update: {
          old_player_id?: string
          new_player_id?: string
          old_slug?: string | null
        }
      }
      team_players: {
        Row: {
          id: string
          team_id: string
          player_id: string
          is_captain: boolean
          active: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          team_id: string
          player_id: string
          is_captain?: boolean
          active?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          team_id?: string
          player_id?: string
          is_captain?: boolean
          active?: boolean
          updated_at?: string
        }
      }
      rounds: {
        Row: {
          id: string
          category_id: string
          phase: "regular" | "quarterfinal" | "semifinal" | "final" | "third_place" | "placement"
          round_number: number
          name: string
          scheduled_date: string | null
          status: "scheduled" | "completed" | "cancelled"
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          category_id: string
          phase?: "regular" | "quarterfinal" | "semifinal" | "final" | "third_place" | "placement"
          round_number: number
          name: string
          scheduled_date?: string | null
          status?: "scheduled" | "completed" | "cancelled"
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          category_id?: string
          phase?: "regular" | "quarterfinal" | "semifinal" | "final" | "third_place" | "placement"
          round_number?: number
          name?: string
          scheduled_date?: string | null
          status?: "scheduled" | "completed" | "cancelled"
          updated_at?: string
        }
      }
      series: {
        Row: {
          id: string
          round_id: string
          category_id: string
          home_team_id: string
          away_team_id: string
          scheduled_date: string | null
          scheduled_time: string | null
          original_scheduled_date: string | null
          original_scheduled_time: string | null
          rescheduled_reason: string | null
          status: "scheduled" | "rescheduled" | "in_progress" | "completed" | "walkover" | "cancelled"
          is_general_walkover: boolean
          walkover_winner_team_id: string | null
          winner_team_id: string | null
          home_courts_won: number | null
          away_courts_won: number | null
          notes: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          round_id: string
          category_id: string
          home_team_id: string
          away_team_id: string
          scheduled_date?: string | null
          scheduled_time?: string | null
          original_scheduled_date?: string | null
          original_scheduled_time?: string | null
          rescheduled_reason?: string | null
          status?: "scheduled" | "rescheduled" | "in_progress" | "completed" | "walkover" | "cancelled"
          is_general_walkover?: boolean
          walkover_winner_team_id?: string | null
          winner_team_id?: string | null
          home_courts_won?: number | null
          away_courts_won?: number | null
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          round_id?: string
          category_id?: string
          home_team_id?: string
          away_team_id?: string
          scheduled_date?: string | null
          scheduled_time?: string | null
          original_scheduled_date?: string | null
          original_scheduled_time?: string | null
          rescheduled_reason?: string | null
          status?: "scheduled" | "rescheduled" | "in_progress" | "completed" | "walkover" | "cancelled"
          is_general_walkover?: boolean
          walkover_winner_team_id?: string | null
          winner_team_id?: string | null
          home_courts_won?: number | null
          away_courts_won?: number | null
          notes?: string | null
          updated_at?: string
        }
      }
      court_matches: {
        Row: {
          id: string
          series_id: string
          court_number: number
          home_player_1_id: string | null
          home_player_2_id: string | null
          away_player_1_id: string | null
          away_player_2_id: string | null
          score: string | null
          winner_team_id: string | null
          is_court_walkover: boolean
          home_sets_won: number | null
          away_sets_won: number | null
          home_games_won: number | null
          away_games_won: number | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          series_id: string
          court_number: number
          home_player_1_id?: string | null
          home_player_2_id?: string | null
          away_player_1_id?: string | null
          away_player_2_id?: string | null
          score?: string | null
          winner_team_id?: string | null
          is_court_walkover?: boolean
          home_sets_won?: number | null
          away_sets_won?: number | null
          home_games_won?: number | null
          away_games_won?: number | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          series_id?: string
          court_number?: number
          home_player_1_id?: string | null
          home_player_2_id?: string | null
          away_player_1_id?: string | null
          away_player_2_id?: string | null
          score?: string | null
          winner_team_id?: string | null
          is_court_walkover?: boolean
          home_sets_won?: number | null
          away_sets_won?: number | null
          home_games_won?: number | null
          away_games_won?: number | null
          updated_at?: string
        }
      }
      standings_snapshot: {
        Row: {
          id: string
          category_id: string
          team_id: string
          played: number
          won: number
          lost: number
          points: number
          courts_won: number
          courts_lost: number
          courts_diff: number
          sets_won: number
          sets_lost: number
          sets_diff: number
          games_won: number
          games_lost: number
          games_diff: number
          position: number
          updated_at: string
        }
        Insert: {
          id?: string
          category_id: string
          team_id: string
          played?: number
          won?: number
          lost?: number
          points?: number
          courts_won?: number
          courts_lost?: number
          courts_diff?: number
          sets_won?: number
          sets_lost?: number
          sets_diff?: number
          games_won?: number
          games_lost?: number
          games_diff?: number
          position?: number
          updated_at?: string
        }
        Update: {
          id?: string
          category_id?: string
          team_id?: string
          played?: number
          won?: number
          lost?: number
          points?: number
          courts_won?: number
          courts_lost?: number
          courts_diff?: number
          sets_won?: number
          sets_lost?: number
          sets_diff?: number
          games_won?: number
          games_lost?: number
          games_diff?: number
          position?: number
          updated_at?: string
        }
      }
      tournament_photos: {
        Row: {
          id: string
          tournament_id: string
          category_id: string | null
          storage_path: string
          caption: string | null
          sort_order: number
          created_at: string
        }
        Insert: {
          id?: string
          tournament_id: string
          category_id?: string | null
          storage_path: string
          caption?: string | null
          sort_order?: number
          created_at?: string
        }
        Update: {
          id?: string
          tournament_id?: string
          category_id?: string | null
          storage_path?: string
          caption?: string | null
          sort_order?: number
        }
      }
      tournament_sponsors: {
        Row: {
          id: string
          tournament_id: string
          name: string
          storage_path: string
          sort_order: number
          created_at: string
        }
        Insert: {
          id?: string
          tournament_id: string
          name: string
          storage_path: string
          sort_order?: number
          created_at?: string
        }
        Update: {
          id?: string
          tournament_id?: string
          name?: string
          storage_path?: string
          sort_order?: number
        }
      }
      interparque_editions: {
        Row: {
          id: string
          number: number
          start_date: string
          sundays_count: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          number: number
          start_date: string
          sundays_count: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          number?: number
          start_date?: string
          sundays_count?: number
          updated_at?: string
        }
      }
      interparque_players: {
        Row: {
          id: string
          edition_id: string
          first_name: string
          last_name: string
          active: boolean
          is_champion: boolean
          player_id: string | null // migración 024
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          edition_id: string
          first_name: string
          last_name: string
          active?: boolean
          is_champion?: boolean
          player_id?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          edition_id?: string
          first_name?: string
          last_name?: string
          active?: boolean
          is_champion?: boolean
          player_id?: string | null
          updated_at?: string
        }
      }
      interparque_matches: {
        Row: {
          id: string
          edition_id: string
          player_a_id: string
          player_b_id: string
          match_date: string | null
          score: string | null
          status: "scheduled" | "completed"
          winner_player_id: string | null
          is_walkover?: boolean // migración 039
          games_a: number
          games_b: number
          points_a: number
          points_b: number
          notes: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          edition_id: string
          player_a_id: string
          player_b_id: string
          match_date?: string | null
          score?: string | null
          status?: "scheduled" | "completed"
          winner_player_id?: string | null
          is_walkover?: boolean
          games_a?: number
          games_b?: number
          points_a?: number
          points_b?: number
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          edition_id?: string
          player_a_id?: string
          player_b_id?: string
          match_date?: string | null
          score?: string | null
          status?: "scheduled" | "completed"
          winner_player_id?: string | null
          is_walkover?: boolean
          games_a?: number
          games_b?: number
          points_a?: number
          points_b?: number
          notes?: string | null
          updated_at?: string
        }
      }
      circuito_editions: {
        Row: {
          id: string
          slug: string
          name: string
          month: number
          year: number
          status: "upcoming" | "active" | "finished"
          registration_open?: boolean // migración 028: falta si no se corrió
          registration_closes_on?: string | null // migración 031: ídem
          created_at: string
        }
        Insert: {
          id?: string
          slug: string
          name: string
          month: number
          year: number
          status?: "upcoming" | "active" | "finished"
          registration_open?: boolean
          registration_closes_on?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          slug?: string
          name?: string
          month?: number
          year?: number
          status?: "upcoming" | "active" | "finished"
          registration_open?: boolean
          registration_closes_on?: string | null
        }
      }
      circuito_categories: {
        Row: {
          id: string
          edition_id: string
          name: string
          slug: string
          type: "single" | "dobles"
          draw_size: number | null
          sort_order: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          edition_id: string
          name: string
          slug: string
          type: "single" | "dobles"
          draw_size?: number | null
          sort_order?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          edition_id?: string
          name?: string
          slug?: string
          type?: "single" | "dobles"
          draw_size?: number | null
          sort_order?: number
          updated_at?: string
        }
      }
      circuito_participants: {
        Row: {
          id: string
          category_id: string
          player_id: string | null
          player_2_id: string | null
          display_name: string
          seed: number | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          category_id: string
          player_id?: string | null
          player_2_id?: string | null
          display_name: string
          seed?: number | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          category_id?: string
          player_id?: string | null
          player_2_id?: string | null
          display_name?: string
          seed?: number | null
          updated_at?: string
        }
      }
      circuito_matches: {
        Row: {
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
          is_retirement?: boolean // migración 026: falta si no se corrió
          third_set_is_super_tiebreak?: boolean | null // migración 027: ídem
          status: "pending" | "scheduled" | "played" | "walkover"
          scheduled_date: string | null
          scheduled_time: string | null
          venue_id?: string | null // migración 034: ídem
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          category_id: string
          bracket: "main" | "repechaje"
          round_number: number
          position?: number
          zone?: "A" | "B" | null
          participant_a_id?: string | null
          participant_b_id?: string | null
          score?: string | null
          winner_id?: string | null
          is_walkover?: boolean
          is_retirement?: boolean
          third_set_is_super_tiebreak?: boolean | null
          status?: "pending" | "scheduled" | "played" | "walkover"
          scheduled_date?: string | null
          scheduled_time?: string | null
          venue_id?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          category_id?: string
          bracket?: "main" | "repechaje"
          round_number?: number
          position?: number
          zone?: "A" | "B" | null
          participant_a_id?: string | null
          participant_b_id?: string | null
          score?: string | null
          winner_id?: string | null
          is_walkover?: boolean
          is_retirement?: boolean
          third_set_is_super_tiebreak?: boolean | null
          status?: "pending" | "scheduled" | "played" | "walkover"
          scheduled_date?: string | null
          scheduled_time?: string | null
          venue_id?: string | null
          updated_at?: string
        }
      }
      circuito_ranking_points: {
        Row: {
          id: string
          player_id: string
          category_id: string
          edition_id: string
          points: number
          computed_at: string
        }
        Insert: {
          id?: string
          player_id: string
          category_id: string
          edition_id: string
          points: number
          computed_at?: string
        }
        Update: {
          id?: string
          player_id?: string
          category_id?: string
          edition_id?: string
          points?: number
          computed_at?: string
        }
      }
      // Inscripción online (migración 029). Privadas: solo service role. Desde la 035 van
      // edition_id y category_id, o americano_id y americano_category_id, nunca las dos.
      circuito_registrations: {
        Row: {
          id: string
          edition_id: string | null
          americano_id?: string | null // migración 035: falta si no se corrió
          player_name: string
          contact_phone: string
          created_at: string
        }
        Insert: {
          id?: string
          edition_id?: string | null
          americano_id?: string | null
          player_name: string
          contact_phone: string
          created_at?: string
        }
        Update: {
          player_name?: string
          contact_phone?: string
        }
      }
      circuito_registration_categories: {
        Row: {
          id: string
          registration_id: string
          category_id: string | null
          americano_category_id?: string | null // migración 035: falta si no se corrió
          partner_name: string | null
          status: "pending" | "confirmed" | "rejected"
          paid: boolean
          participant_id?: string | null // migración 031: falta si no se corrió
          // Migración 036, solo en americanos: las fichas con las que se confirmó.
          player_id?: string | null
          player_2_id?: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          registration_id: string
          category_id?: string | null
          americano_category_id?: string | null
          partner_name?: string | null
          status?: "pending" | "confirmed" | "rejected"
          paid?: boolean
          participant_id?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          category_id?: string
          partner_name?: string | null
          status?: "pending" | "confirmed" | "rejected"
          paid?: boolean
          participant_id?: string | null
          player_id?: string | null
          player_2_id?: string | null
          updated_at?: string
        }
      }
      // Migración 031. Lectura pública, sin datos personales.
      circuito_race_exclusions: {
        Row: {
          id: string
          player_id: string
          category_slug: string
          year: number
          created_at: string
        }
        Insert: {
          id?: string
          player_id: string
          category_slug: string
          year: number
          created_at?: string
        }
        Update: {
          player_id?: string
          category_slug?: string
          year?: number
        }
      }
      // Migración 032. Privada: solo la service role.
      circuito_draw_rankings: {
        Row: {
          category_id: string
          positions: Record<string, number>
          choices: { picked: string[]; among: string[] }[]
          created_at: string
          updated_at: string
        }
        Insert: {
          category_id: string
          positions: Record<string, number>
          choices?: { picked: string[]; among: string[] }[]
          created_at?: string
          updated_at?: string
        }
        Update: {
          positions?: Record<string, number>
          choices?: { picked: string[]; among: string[] }[]
          updated_at?: string
        }
      }
      // Migración 033. Va category_id o master_category_id, nunca las dos.
      circuito_zone_tie_choices: {
        Row: {
          id: string
          category_id: string | null
          master_category_id: string | null
          zone: "A" | "B" | "unica"
          tied_ids: string[]
          picked_ids: string[]
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          category_id?: string | null
          master_category_id?: string | null
          zone: "A" | "B" | "unica"
          tied_ids: string[]
          picked_ids: string[]
          created_at?: string
          updated_at?: string
        }
        Update: {
          tied_ids?: string[]
          picked_ids?: string[]
          updated_at?: string
        }
      }
      // Migración 034. Se carga por SQL: no hay pantalla para agregar o cambiar una sede.
      circuito_venues: {
        Row: {
          id: string
          name: string
          address: string
          map_url: string
          display_order: number
          created_at: string
        }
        Insert: {
          id: string
          name: string
          address: string
          map_url: string
          display_order?: number
          created_at?: string
        }
        Update: {
          name?: string
          address?: string
          map_url?: string
          display_order?: number
        }
      }
      // Migración 035. Los resultados se leen con la clave pública recién con el americano
      // terminado. Los puntos no se guardan: lib/circuito/americanos.ts.
      circuito_americanos: {
        Row: {
          id: string
          date: string
          kind: "single" | "doble" | "mixto" | "aniversario"
          awards_points: boolean
          status: "upcoming" | "finished"
          registration_open: boolean
          registration_closes_on: string | null
          winner_team?: string | null // migración 036: falta si no se corrió
          calendar_date?: string | null // migración 037: falta si no se corrió
          created_at: string
        }
        Insert: {
          id?: string
          date: string
          kind: "single" | "doble" | "mixto" | "aniversario"
          awards_points: boolean
          status?: "upcoming" | "finished"
          registration_open?: boolean
          registration_closes_on?: string | null
          winner_team?: string | null
          calendar_date?: string | null
          created_at?: string
        }
        Update: {
          date?: string
          status?: "upcoming" | "finished"
          registration_open?: boolean
          registration_closes_on?: string | null
          winner_team?: string | null
          calendar_date?: string | null
        }
      }
      circuito_americano_categories: {
        Row: {
          id: string
          americano_id: string
          category_slug: string
          created_at: string
        }
        Insert: {
          id?: string
          americano_id: string
          category_slug: string
          created_at?: string
        }
        Update: Record<string, never>
      }
      // Una fila por jugador; en dobles y mixto, las dos de la pareja comparten pair_id.
      circuito_americano_results: {
        Row: {
          id: string
          category_id: string
          player_id: string
          step: "champion" | "runner_up" | "semifinal" | "quarterfinal" | "round_of_16" | "participant"
          pair_id: string | null
          pair_order: 1 | 2 | null
          created_at: string
        }
        Insert: {
          id?: string
          category_id: string
          player_id: string
          step: "champion" | "runner_up" | "semifinal" | "quarterfinal" | "round_of_16" | "participant"
          pair_id?: string | null
          pair_order?: 1 | 2 | null
          created_at?: string
        }
        Update: {
          player_id?: string
          step?: "champion" | "runner_up" | "semifinal" | "quarterfinal" | "round_of_16" | "participant"
          pair_id?: string | null
          pair_order?: 1 | 2 | null
        }
      }
      // Migración 030.
      public_form_submissions: {
        Row: {
          id: string
          form: string
          origin_hash: string
          created_at: string
        }
        Insert: {
          id?: string
          form: string
          origin_hash: string
          created_at?: string
        }
        Update: Record<string, never>
      }
      // Migración 038: solo-agregar, sin Update. Solo service role (lib/data/parque-coin).
      parque_coin_rules: {
        Row: {
          id: number
          concept: CoinConcept
          coins: number
          valid_from: string
          created_at: string
        }
        Insert: Record<string, never>
        Update: Record<string, never>
      }
      parque_coin_movements: {
        Row: {
          id: number
          player_id: string
          amount: number
          reason: CoinReason
          reference: string
          revision: number
          rule_id: number | null
          reverses_id: number | null
          credited_at: string
          expires_on: string | null
          detail: string | null
          created_by: string | null
        }
        Insert: {
          player_id: string
          amount: number
          reason: CoinReason
          reference: string
          revision?: number
          rule_id?: number | null
          reverses_id?: number | null
          credited_at?: string
          expires_on?: string | null
          detail?: string | null
          created_by?: string | null
        }
        Update: Record<string, never>
      }
      // Migración 039: una sola fila, desde que Parque Coin empieza.
      parque_coin_start: {
        Row: {
          only_row: true
          started_at: string
          started_by: string
        }
        Insert: { started_by: string }
        Update: Record<string, never>
      }
      // Migración 040: qué oculta cada jugador de su perfil. Sin fila, nada.
      player_profile_visibility: {
        Row: {
          player_id: string
          show_record: boolean
          show_titles: boolean
          updated_at: string
        }
        Insert: {
          player_id: string
          show_record?: boolean
          show_titles?: boolean
          updated_at?: string
        }
        Update: {
          show_record?: boolean
          show_titles?: boolean
          updated_at?: string
        }
      }
    }
    Views: { [_ in never]: never }
    Functions: {
      // Migraciones 038 y 039. Devuelve el id del movimiento.
      parque_coin_redeem: {
        Args: {
          p_player_id: string
          p_coins: number
          p_reference: string
          p_detail: string | null
          p_created_by: string
          p_balance: number
          p_movements_read: number
          p_day: string
        }
        Returns: number
      }
    }
    Enums: { [_ in never]: never }
    CompositeTypes: { [_ in never]: never }
  }
}
