"use server"
/* eslint-disable @typescript-eslint/no-explicit-any */

import { teamsToDeactivate } from "@/lib/liga/registration/protectedTeams"
import { fetchActivePlayers } from "@/lib/players/fetchActivePlayers"
import { revalidatePath } from "next/cache"
import { z } from "zod"
import { findLigaNameConflicts, type LigaNameConflict } from "@/lib/players/ligaNameConflicts"
import { createAdminClient } from "@/lib/supabase/admin"
import type { Database } from "@/lib/supabase/types"
import { createClient } from "@/lib/supabase/server"
import { isAdminUser } from "@/lib/auth/admin"
import { generalWalkoverCourts } from "@/lib/tournament/generalWalkoverCourts"
import { validateCourtWalkovers } from "@/lib/tournament/courtWalkoverRule"
import { validateSeriesResultTeams } from "@/lib/tournament/validateSeriesResultTeams"
import { resolveCourtWinnersFromScores } from "@/lib/tournament/resolveCourtWinners"
import { resolveSeriesWinner } from "@/lib/tournament/calculateSeriesResult"
import { recalculateAndPersistStandings } from "@/lib/data/standings"
import { resolveScheduleChange } from "@/lib/liga/fixture/resolveScheduleChange"
import { isCategoryReadyToClose } from "@/lib/tournament/isCategoryReadyToClose"
import { getAllTournaments } from "@/lib/data/tournaments"
import { isUuid } from "@/lib/uuid"
import { getCategoriesForTournament } from "@/lib/data/categories"
import {
  getPhotos,
  addPhoto,
  validatePhotoFile,
  deletePhoto,
  reorderPhotos,
  type TournamentPhoto,
} from "@/lib/data/tournament-photos"
import {
  validateFinalists,
  validatePlacementSpec,
  validatePlayoffTeamIds,
  placementRoundNumber,
  type SemifinalResultRow,
} from "@/lib/playoffs/validatePlayoffTeams"
import { BRACKET_SIZE, parsePlacementMode, parsePlayoffFormat, placementLabel } from "@/lib/playoffs/generateProvisionalBracket"
import { formatNeedsMoreTeams } from "@/lib/playoffs/adminBracket"
import { planCloseRegularPhase } from "@/lib/playoffs/closeRegularPhase"
import { loadCreationContext } from "@/lib/playoffs/creationContext"
import { evaluateMatchCreation, playoffSeriesOf } from "@/lib/playoffs/matchCreation"
import { PLACEMENT_MODES, PLAYOFF_FORMATS, type PlacementMode, type PlayoffFormat } from "@/lib/playoffs/types"
import { isCheckViolation, isMissingColumnError, MIGRATION_021_MESSAGE } from "@/lib/playoffs/migration021"
import { MIGRATION_023_MESSAGE } from "@/lib/playoffs/migration023"
import { isMissingTableError, MIGRATION_022_MESSAGE } from "@/lib/playoffs/migration022"
import { SLOT_PHASES, slotScheduleInputSchema, type PlayoffSlotSchedule, type SlotPhase } from "@/lib/playoffs/slotSchedule"

// ——— Public types ———

export type CategoryForAdmin = {
  id: string
  name: string
  slug: string
  // Formato de la fase final (migración 021). Opcionales: otros paneles arman
  // categorías sin estos datos, y sin la migración no existen en la base.
  playoffFormat?: PlayoffFormat | null
  placementMode?: PlacementMode
}

export type PlayerInfo = {
  id: string
  displayName: string
}

export type TeamForAdmin = {
  id: string
  name: string
  slug: string
  players: { teamPlayerId: string; playerId: string; displayName: string; isCaptain: boolean }[]
}

export type CourtForAdmin = {
  courtNumber: 1 | 2 | 3
  homePlayer1Id: string | null
  homePlayer2Id: string | null
  awayPlayer1Id: string | null
  awayPlayer2Id: string | null
  score: string | null
  winnerTeamId: string | null
  isWalkover: boolean
}

export type SeriesForAdmin = {
  id: string
  homeTeam: { id: string; name: string; players: PlayerInfo[] }
  awayTeam: { id: string; name: string; players: PlayerInfo[] }
  scheduledDate: string | null
  scheduledTime: string | null
  originalScheduledDate: string | null
  originalScheduledTime: string | null
  status: string
  isGeneralWalkover: boolean
  walkoverWinnerId: string | null
  courts: CourtForAdmin[]
}

export type RoundForAdmin = {
  id: string
  name: string
  roundNumber: number
  series: SeriesForAdmin[]
}

// ——— Read actions ———

export async function getAdminCategories(): Promise<CategoryForAdmin[]> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!isAdminUser(user)) return []

  const { data: tournament } = await supabase
    .from("tournaments")
    .select("id")
    .eq("status", "active")
    .limit(1)
    .single()

  if (!tournament) return []

  // select("*") a propósito: listar playoff_format fallaría si la migración 021
  // todavía no está corrida; así la columna ausente simplemente no viene.
  const { data } = await supabase
    .from("categories")
    .select("*")
    .eq("tournament_id", (tournament as any).id)
    .order("sort_order")

  return ((data ?? []) as any[]).map((row) => ({
    id: row.id,
    name: row.name,
    slug: row.slug,
    playoffFormat: parsePlayoffFormat(row.playoff_format) ?? null,
    placementMode: parsePlacementMode(row.placement_mode),
  }))
}

export async function getTeamsForAdmin(categoryId: string): Promise<TeamForAdmin[]> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!isAdminUser(user)) return []

  const { data } = await supabase
    .from("teams")
    .select(
      "id, name, slug, team_players(id, player_id, is_captain, active, players(id, display_name))",
    )
    .eq("category_id", categoryId)
    .eq("active", true)
    .order("name")

  if (!data) return []

  return (data as any[]).map((team) => ({
    id: team.id,
    name: team.name,
    slug: team.slug,
    players: (team.team_players as any[])
      .filter((tp) => tp.active)
      .map((tp) => ({
        teamPlayerId: tp.id,
        playerId: tp.player_id,
        displayName: tp.players?.display_name ?? "",
        isCaptain: tp.is_captain ?? false,
      })),
  }))
}

export async function getRoundsForAdmin(categoryId: string): Promise<RoundForAdmin[]> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!isAdminUser(user)) return []

  const [roundsResult, teamsResult] = await Promise.all([
    supabase
      .from("rounds")
      .select(
        `id, name, round_number,
        series(
          id, status, is_general_walkover, walkover_winner_team_id,
          scheduled_date, scheduled_time,
          original_scheduled_date, original_scheduled_time,
          home_team_id, away_team_id,
          court_matches(
            court_number, home_player_1_id, home_player_2_id,
            away_player_1_id, away_player_2_id,
            score, winner_team_id, is_court_walkover
          )
        )`,
      )
      .eq("category_id", categoryId)
      .eq("phase", "regular")
      .order("round_number"),
    supabase
      .from("teams")
      .select("id, name, team_players(id, player_id, active, players(id, display_name))")
      .eq("category_id", categoryId)
      .eq("active", true),
  ])

  if (roundsResult.error || !roundsResult.data) return []

  const teamMap = new Map<string, { id: string; name: string; players: PlayerInfo[] }>()
  for (const team of (teamsResult.data ?? []) as any[]) {
    teamMap.set(team.id, {
      id: team.id,
      name: team.name,
      players: (team.team_players as any[])
        .filter((tp) => tp.active)
        .map((tp) => ({ id: tp.player_id, displayName: tp.players?.display_name ?? "" })),
    })
  }

  return (roundsResult.data as any[]).map((round) => ({
    id: round.id,
    name: round.name,
    roundNumber: round.round_number,
    series: (round.series as any[] ?? []).map((s) => {
      const homeTeam = teamMap.get(s.home_team_id) ?? {
        id: s.home_team_id,
        name: "Equipo desconocido",
        players: [],
      }
      const awayTeam = teamMap.get(s.away_team_id) ?? {
        id: s.away_team_id,
        name: "Equipo desconocido",
        players: [],
      }
      const courts: CourtForAdmin[] = ([1, 2, 3] as const).map((n) => {
        const cm = (s.court_matches as any[] ?? []).find((c: any) => c.court_number === n)
        return {
          courtNumber: n,
          homePlayer1Id: cm?.home_player_1_id ?? null,
          homePlayer2Id: cm?.home_player_2_id ?? null,
          awayPlayer1Id: cm?.away_player_1_id ?? null,
          awayPlayer2Id: cm?.away_player_2_id ?? null,
          score: cm?.score ?? null,
          winnerTeamId: cm?.winner_team_id ?? null,
          isWalkover: cm?.is_court_walkover ?? false,
        }
      })
      return {
        id: s.id,
        homeTeam,
        awayTeam,
        scheduledDate: s.scheduled_date ?? null,
        scheduledTime: s.scheduled_time ?? null,
        originalScheduledDate: s.original_scheduled_date ?? null,
        originalScheduledTime: s.original_scheduled_time ?? null,
        status: s.status,
        isGeneralWalkover: s.is_general_walkover,
        walkoverWinnerId: s.walkover_winner_team_id ?? null,
        courts,
      }
    }),
  }))
}

// ——— Mutation actions ———

function slugify(str: string): string {
  return str
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
}

export type PlayerInput = {
  teamPlayerId: string | null
  playerId: string | null
  displayName: string
  isCaptain: boolean
  // El organizador ya confirmó que este nombre es otra persona (no preguntar de nuevo).
  confirmedDistinct?: boolean
}

export type TeamInput = {
  id: string | null
  name: string
  players: PlayerInput[]
}

export async function saveTeamPlayers(
  categoryId: string,
  teams: TeamInput[],
): Promise<{ success: boolean; error?: string; conflicts?: LigaNameConflict[] }> {
  const authClient = await createClient()
  const {
    data: { user },
  } = await authClient.auth.getUser()
  if (!isAdminUser(user)) {
    return { success: false, error: "No autorizado" }
  }

  const supabase = createAdminClient()

  try {
    // Antes de escribir nada: ¿algún nombre nuevo (o renombrado) se parece a un
    // jugador ya cargado? Una ficha repetida parte los puntos del ranking.
    let activePlayers: Awaited<ReturnType<typeof fetchActivePlayers>>
    try {
      activePlayers = await fetchActivePlayers(supabase)
    } catch (e) {
      console.error("saveTeamPlayers: error leyendo jugadores", categoryId, e)
      return { success: false, error: "No se pudieron leer los jugadores. Probá de nuevo." }
    }
    const conflicts = findLigaNameConflicts(
      teams,
      activePlayers.map((p) => ({ id: p.id, displayName: p.display_name })),
    )
    if (conflicts.length > 0) {
      return { success: false, error: "Hay nombres que se parecen a jugadores ya cargados.", conflicts }
    }

    const { data: currentTeams } = await supabase
      .from("teams")
      .select("id")
      .eq("category_id", categoryId)
      .eq("active", true)

    const inputIds = new Set(teams.filter((t) => t.id).map((t) => t.id!))

    // Los equipos aprobados desde una inscripción online no se dan de baja
    // por no figurar en esta lista: la baja se hace desde Inscripciones, con
    // su historial.
    const currentIds = ((currentTeams ?? []) as Array<{ id: string }>).map((t) => t.id)
    const { data: registered } = currentIds.length
      ? await supabase.from("liga_registrations").select("team_id").eq("status", "approved").in("team_id", currentIds)
      : { data: [] }
    const protectedIds = ((registered ?? []) as Array<{ team_id: string }>).map((r) => r.team_id)

    for (const id of teamsToDeactivate(currentIds, inputIds, protectedIds)) {
      await supabase.from("team_players").update({ active: false }).eq("team_id", id)
      await supabase.from("teams").update({ active: false }).eq("id", id)
    }

    for (const team of teams) {
      let teamId = team.id

      if (!teamId) {
        const slug = `${slugify(team.name)}-${Date.now()}`
        const { data: newTeam } = await supabase
          .from("teams")
          .insert({ category_id: categoryId, name: team.name, slug, active: true })
          .select("id")
          .single()
        if (!newTeam) continue
        teamId = (newTeam as any).id
      } else {
        await supabase.from("teams").update({ name: team.name }).eq("id", teamId)
      }

      const { data: currentTPs } = await supabase
        .from("team_players")
        .select("id, player_id")
        .eq("team_id", teamId)
        .eq("active", true)

      const inputTPIds = new Set(
        team.players.filter((p) => p.teamPlayerId).map((p) => p.teamPlayerId!),
      )

      for (const tp of (currentTPs ?? []) as any[]) {
        if (!inputTPIds.has(tp.id)) {
          await supabase.from("team_players").update({ active: false }).eq("id", tp.id)
        }
      }

      for (const player of team.players) {
        if (!player.displayName.trim()) continue

        if (!player.playerId) {
          const { data: newPlayer } = await supabase
            .from("players")
            .insert({
              display_name: player.displayName.trim(),
              first_name: player.displayName.trim(),
              last_name: "",
              active: true,
            })
            .select("id")
            .single()
          if (!newPlayer) continue
          await supabase.from("team_players").insert({
            team_id: teamId,
            player_id: (newPlayer as any).id,
            active: true,
            is_captain: player.isCaptain ?? false,
          })
        } else {
          await supabase
            .from("players")
            .update({ display_name: player.displayName.trim() })
            .eq("id", player.playerId)
          if (player.teamPlayerId) {
            await supabase
              .from("team_players")
              .update({ is_captain: player.isCaptain ?? false })
              .eq("id", player.teamPlayerId)
          } else {
            // Jugador que ya existía y se eligió para este equipo (no estaba
            // vinculado): se vincula, o se reactiva si ya había estado.
            const { data: link } = await supabase
              .from("team_players")
              .select("id")
              .eq("team_id", teamId)
              .eq("player_id", player.playerId)
              .maybeSingle()
            if (link) {
              await supabase
                .from("team_players")
                .update({ active: true, is_captain: player.isCaptain ?? false })
                .eq("id", (link as any).id)
            } else {
              await supabase.from("team_players").insert({
                team_id: teamId,
                player_id: player.playerId,
                active: true,
                is_captain: player.isCaptain ?? false,
              })
            }
          }
        }
      }

      const captainName = team.players.find((p) => p.isCaptain)?.displayName.trim() ?? null
      await supabase.from("teams").update({ captain_name: captainName }).eq("id", teamId)
    }

    revalidatePath("/panel-liga")
    revalidatePath("/ligas-invierno-verano", "layout")
    revalidatePath("/")
    return { success: true }
  } catch (e) {
    return { success: false, error: String(e) }
  }
}

export type CourtInput = {
  courtNumber: 1 | 2 | 3
  homePlayer1Id: string | null
  homePlayer2Id: string | null
  awayPlayer1Id: string | null
  awayPlayer2Id: string | null
  score: string
  winnerTeamId: string | null
  isWalkover: boolean
}

export type SeriesResultInput = {
  seriesId: string
  homeTeamId: string
  awayTeamId: string
  isGeneralWalkover: boolean
  walkoverWinnerId: string | null
  courts: CourtInput[]
}

// `warning`: la serie se guardó, pero algo posterior (la tabla) falló.
export type SaveSeriesResultResponse = { success: boolean; error?: string; warning?: string }

const SAVE_SERIES_ERROR = "No se pudo guardar el resultado de la serie. Probá de nuevo."
const STANDINGS_WARNING =
  "El resultado se guardó, pero no se pudo actualizar la tabla. Tocá “Recalcular tabla” para reintentar."

type CourtMatchInsert = Database["public"]["Tables"]["court_matches"]["Insert"]

type SeriesForSave = {
  category_id: string
  home_team_id: string
  away_team_id: string
  rounds: { phase: string } | null
}

export async function saveSeriesResult(
  input: SeriesResultInput,
): Promise<SaveSeriesResultResponse> {
  const authClient = await createClient()
  const {
    data: { user },
  } = await authClient.auth.getUser()
  if (!isAdminUser(user)) {
    return { success: false, error: "No autorizado" }
  }

  // El WO de cancha solo puede ser en la cancha 3 (WO general no usa input.courts).
  if (!input.isGeneralWalkover) {
    const woError = validateCourtWalkovers(input.courts)
    if (woError) return { success: false, error: woError }
  }

  const supabase = createAdminClient()

  try {
    const { data: seriesData, error: seriesError } = await supabase
      .from("series")
      .select("category_id, home_team_id, away_team_id, rounds!inner(phase)")
      .eq("id", input.seriesId)
      .maybeSingle()
    if (seriesError) {
      console.error("saveSeriesResult: error leyendo la serie", input.seriesId, seriesError)
      return { success: false, error: "No se pudo leer la serie. Probá de nuevo." }
    }
    const seriesRow = seriesData as unknown as SeriesForSave | null
    if (!seriesRow) {
      return { success: false, error: "La serie no existe. Recargá la página." }
    }

    // Los equipos salen de la base; los del cliente solo se aceptan si coinciden.
    const homeTeamId = seriesRow.home_team_id
    const awayTeamId = seriesRow.away_team_id
    const teamsError = validateSeriesResultTeams(input, { homeTeamId, awayTeamId })
    if (teamsError) return { success: false, error: teamsError }

    // COR-03: el ganador de cada cancha sale del score (que es lo que lee la
    // tabla): uno que lo contradice, o un score ilegible fuera de un W.O., se rechaza.
    const courtWinners = resolveCourtWinnersFromScores(
      input.courts,
      { homeTeamId, awayTeamId },
      { isGeneralWalkover: input.isGeneralWalkover },
    )
    if (!courtWinners.ok) return { success: false, error: courtWinners.error }
    const courts = courtWinners.courts

    const categoryId = seriesRow.category_id
    const isRegularPhase = seriesRow.rounds?.phase === "regular"

    if (input.isGeneralWalkover && input.walkoverWinnerId) {
      const walkoverWinnerId = input.walkoverWinnerId
      const isHome = walkoverWinnerId === homeTeamId

      // Primero las canchas: si alguna falla, la serie no queda marcada como WO.
      // Las 3 canchas pasan a 6-0 6-0 a favor del presente, aunque la serie
      // ya tuviera resultados cargados (reglas-liga-invierno.md, OQ-08). Los
      // jugadores que ya estuvieran asignados se conservan.
      for (const court of generalWalkoverCourts(walkoverWinnerId, homeTeamId)) {
        const courtResult = {
          score: court.score,
          winner_team_id: court.winnerTeamId,
          is_court_walkover: false,
        }
        const courtError = await upsertCourtMatch(supabase, input.seriesId, court.courtNumber, courtResult)
        if (courtError) {
          console.error("saveSeriesResult: error guardando cancha (WO general)", input.seriesId, court.courtNumber, courtError)
          return { success: false, error: `No se pudo guardar la cancha ${court.courtNumber}. Probá de nuevo.` }
        }
      }

      const { error: updateError } = await supabase
        .from("series")
        .update({
          is_general_walkover: true,
          walkover_winner_team_id: walkoverWinnerId,
          winner_team_id: walkoverWinnerId,
          home_courts_won: isHome ? 3 : 0,
          away_courts_won: isHome ? 0 : 3,
          status: "walkover",
        })
        .eq("id", input.seriesId)
      if (updateError) {
        console.error("saveSeriesResult: error actualizando la serie (WO general)", input.seriesId, updateError)
        return { success: false, error: SAVE_SERIES_ERROR }
      }

      return finishSeriesSave(categoryId, isRegularPhase)
    }

    for (const court of courts) {
      // Normalizar el score del WO de cancha: si es placeholder "W.O." o vacío,
      // guardarlo como score real según quién gana (desde perspectiva del local).
      const normalizedScore = court.isWalkover
        ? court.winnerTeamId === homeTeamId
          ? "6-0 6-0"
          : court.winnerTeamId === awayTeamId
            ? "0-6 0-6"
            : court.score || null
        : court.score || null

      const matchData = {
        home_player_1_id: court.homePlayer1Id,
        home_player_2_id: court.homePlayer2Id,
        away_player_1_id: court.awayPlayer1Id,
        away_player_2_id: court.awayPlayer2Id,
        score: normalizedScore,
        winner_team_id: court.winnerTeamId,
        is_court_walkover: court.isWalkover,
      }

      const courtError = await upsertCourtMatch(supabase, input.seriesId, court.courtNumber, matchData)
      if (courtError) {
        console.error("saveSeriesResult: error guardando cancha", input.seriesId, court.courtNumber, courtError)
        return { success: false, error: `No se pudo guardar la cancha ${court.courtNumber}. Probá de nuevo.` }
      }
    }

    const { winnerId, homeCourtsWon, awayCourtsWon } = resolveSeriesWinner(
      courts.map((c) => ({ winnerTeamId: c.winnerTeamId })),
      homeTeamId,
      awayTeamId,
    )

    const { error: updateError } = await supabase
      .from("series")
      .update({
        is_general_walkover: false,
        walkover_winner_team_id: null,
        home_courts_won: homeCourtsWon,
        away_courts_won: awayCourtsWon,
        winner_team_id: winnerId,
        status: winnerId ? "completed" : "in_progress",
      })
      .eq("id", input.seriesId)
    if (updateError) {
      console.error("saveSeriesResult: error actualizando la serie", input.seriesId, updateError)
      return { success: false, error: SAVE_SERIES_ERROR }
    }

    return finishSeriesSave(categoryId, isRegularPhase)
  } catch (e) {
    console.error("saveSeriesResult: error inesperado", input.seriesId, e)
    return { success: false, error: SAVE_SERIES_ERROR }
  }
}

// Actualiza la cancha si ya existe o la crea. Devuelve el error de Supabase
// (de la lectura o de la escritura), o null si salió bien.
async function upsertCourtMatch(
  supabase: ReturnType<typeof createAdminClient>,
  seriesId: string,
  courtNumber: number,
  data: Omit<CourtMatchInsert, "series_id" | "court_number">,
): Promise<{ message: string } | null> {
  const { data: existing, error: selectError } = await supabase
    .from("court_matches")
    .select("id")
    .eq("series_id", seriesId)
    .eq("court_number", courtNumber)
    .maybeSingle()
  if (selectError) return selectError

  const { error } = existing
    ? await supabase
        .from("court_matches")
        .update(data)
        .eq("id", (existing as { id: string }).id)
    : await supabase
        .from("court_matches")
        .insert({ series_id: seriesId, court_number: courtNumber, ...data })
  return error
}

// Recalcula la tabla (solo fase regular) y revalida. La serie ya está
// guardada: si la tabla falla, se avisa con `warning` en vez de dar error.
// recalculateAndPersistStandings lanza si falla cualquiera de sus lecturas o
// escrituras: acá se captura y se avisa con `warning`.
async function finishSeriesSave(
  categoryId: string,
  isRegularPhase: boolean,
): Promise<SaveSeriesResultResponse> {
  let warning: string | undefined
  if (isRegularPhase) {
    try {
      await recalculateAndPersistStandings(categoryId)
    } catch (e) {
      console.error("saveSeriesResult: error recalculando la tabla", categoryId, e)
      warning = STANDINGS_WARNING
    }
  }
  revalidatePath("/panel-liga")
  revalidatePath("/ligas-invierno-verano", "layout")
  revalidatePath("/")
  return warning ? { success: true, warning } : { success: true }
}

// ——— Playoff actions ———

export type StandingForAdmin = {
  teamId: string
  teamName: string
  position: number
}

export type PlayoffSeriesForAdmin = {
  id: string
  roundId: string
  phase: "quarterfinal" | "semifinal" | "final" | "third_place" | "placement"
  homeTeam: { id: string; name: string; players: PlayerInfo[] }
  awayTeam: { id: string; name: string; players: PlayerInfo[] }
  scheduledDate: string | null
  scheduledTime: string | null
  status: string
  isGeneralWalkover: boolean
  walkoverWinnerId: string | null
  winnerTeamId: string | null
  courts: CourtForAdmin[]
}

export async function getStandingsForAdmin(
  categoryId: string
): Promise<StandingForAdmin[]> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!isAdminUser(user)) return []

  const { data } = await supabase
    .from("standings_snapshot")
    .select("team_id, position, teams(id, name)")
    .eq("category_id", categoryId)
    .order("position")

  if (!data) return []

  return (data as any[]).map((row) => ({
    teamId: row.team_id,
    teamName: row.teams?.name ?? "Equipo",
    position: row.position,
  }))
}

export async function getPlayoffSeriesForAdmin(
  categoryId: string
): Promise<PlayoffSeriesForAdmin[]> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!isAdminUser(user)) return []

  const [roundsResult, teamsResult] = await Promise.all([
    supabase
      .from("rounds")
      .select(
        `id, phase,
        series(
          id, status, is_general_walkover, walkover_winner_team_id, winner_team_id,
          scheduled_date, scheduled_time, home_team_id, away_team_id,
          court_matches(
            court_number, home_player_1_id, home_player_2_id,
            away_player_1_id, away_player_2_id,
            score, winner_team_id, is_court_walkover
          )
        )`,
      )
      .eq("category_id", categoryId)
      .neq("phase", "regular")
      .order("round_number"),
    supabase
      .from("teams")
      .select("id, name, team_players(id, player_id, active, players(id, display_name))")
      .eq("category_id", categoryId)
      .eq("active", true),
  ])

  if (roundsResult.error || !roundsResult.data) return []

  const teamMap = new Map<string, { id: string; name: string; players: PlayerInfo[] }>()
  for (const team of (teamsResult.data ?? []) as any[]) {
    teamMap.set(team.id, {
      id: team.id,
      name: team.name,
      players: (team.team_players as any[])
        .filter((tp) => tp.active)
        .map((tp) => ({ id: tp.player_id, displayName: tp.players?.display_name ?? "" })),
    })
  }

  const result: PlayoffSeriesForAdmin[] = []
  for (const round of (roundsResult.data as any[])) {
    for (const s of round.series ?? []) {
      const homeTeam = teamMap.get(s.home_team_id) ?? { id: s.home_team_id, name: "Equipo", players: [] }
      const awayTeam = teamMap.get(s.away_team_id) ?? { id: s.away_team_id, name: "Equipo", players: [] }
      const courts: CourtForAdmin[] = ([1, 2, 3] as const).map((n) => {
        const cm = (s.court_matches as any[] ?? []).find((c: any) => c.court_number === n)
        return {
          courtNumber: n,
          homePlayer1Id: cm?.home_player_1_id ?? null,
          homePlayer2Id: cm?.home_player_2_id ?? null,
          awayPlayer1Id: cm?.away_player_1_id ?? null,
          awayPlayer2Id: cm?.away_player_2_id ?? null,
          score: cm?.score ?? null,
          winnerTeamId: cm?.winner_team_id ?? null,
          isWalkover: cm?.is_court_walkover ?? false,
        }
      })
      result.push({
        id: s.id,
        roundId: round.id,
        phase: round.phase as PlayoffSeriesForAdmin["phase"],
        homeTeam,
        awayTeam,
        scheduledDate: s.scheduled_date ?? null,
        scheduledTime: s.scheduled_time ?? null,
        status: s.status,
        isGeneralWalkover: s.is_general_walkover,
        walkoverWinnerId: s.walkover_winner_team_id ?? null,
        winnerTeamId: s.winner_team_id ?? null,
        courts,
      })
    }
  }

  return result
}

// COR-01 / COR-17: antes de crear una serie de playoffs, los dos equipos tienen
// que ser ids válidos, distintos y de la categoría.
// Devuelve el mensaje de error para el admin, o null si está todo bien.
async function validateNewPlayoffSeries(
  supabase: ReturnType<typeof createAdminClient>,
  categoryId: string,
  homeTeamId: string,
  awayTeamId: string,
): Promise<string | null> {
  const idsError = validatePlayoffTeamIds(homeTeamId, awayTeamId)
  if (idsError) return idsError

  const { data: teamRows, error: teamsError } = await supabase
    .from("teams")
    .select("id")
    .eq("category_id", categoryId)
    .in("id", [homeTeamId, awayTeamId])
  if (teamsError) return "No se pudieron leer los equipos. Probá de nuevo."
  if ((teamRows ?? []).length !== 2) return "Los equipos no son de esta categoría."
  return null
}

// Decisión del club (2026-12-03): un partido de fase final NUEVO solo se crea si
// terminó la fase regular, la tabla está completa y el par es el que da el
// cuadro (lib/playoffs/matchCreation.ts). Se llama solo cuando de verdad se va
// a insertar: reprogramar una serie que ya existe no pasa por acá.
// Además, la final y el 3.er puesto los juegan los ganadores y perdedores de las
// semifinales cargadas (COR-01), salvo en final directa.
async function validateNewPlayoffMatch(
  supabase: ReturnType<typeof createAdminClient>,
  categoryId: string,
  phase: "quarterfinal" | "semifinal" | "final" | "third_place" | "placement",
  homeTeamId: string,
  awayTeamId: string,
): Promise<string | null> {
  const loaded = await loadCreationContext(supabase, categoryId)
  if ("error" in loaded) return loaded.error
  const { context } = loaded
  const blocked = evaluateMatchCreation(context, phase, homeTeamId, awayTeamId)
  if (blocked) return blocked

  if ((phase !== "final" && phase !== "third_place") || context.playoffFormat === "final") return null
  const semis = playoffSeriesOf(context)
    .filter((s) => s.phase === "semifinal")
    .map((s) => ({
      home_team_id: s.homeTeam.id,
      away_team_id: s.awayTeam.id,
      winner_team_id: s.winnerTeamId,
      status: s.status,
    })) satisfies SemifinalResultRow[]
  return validateFinalists(phase, homeTeamId, awayTeamId, semis)
}

async function createQuarterRound(
  supabase: ReturnType<typeof createAdminClient>,
  categoryId: string,
): Promise<string | { success: false; error: string }> {
  const { data: newRound, error: roundError } = await supabase
    .from("rounds")
    .insert({
      category_id: categoryId,
      phase: "quarterfinal",
      round_number: 100,
      name: "Cuartos de Final",
      status: "scheduled",
    })
    .select("id")
    .single()
  if (roundError || !newRound) {
    return { success: false, error: roundError?.message ?? "Error al crear la ronda" }
  }
  return (newRound as any).id
}

export async function createQuarterFinalSeries(
  categoryId: string,
  homeTeamId: string,
  awayTeamId: string,
  scheduledDate: string | null,
  scheduledTime: string | null,
): Promise<{ success: boolean; seriesId?: string; error?: string }> {
  const authClient = await createClient()
  const {
    data: { user },
  } = await authClient.auth.getUser()
  if (!isAdminUser(user)) {
    return { success: false, error: "No autorizado" }
  }

  const supabase = createAdminClient()

  try {
    const teamsError = await validateNewPlayoffSeries(supabase, categoryId, homeTeamId, awayTeamId)
    if (teamsError) return { success: false, error: teamsError }

    // Buscar si ya existe una serie con este par de equipos en CUALQUIER round de cuartos
    // (no solo el round actual) para evitar crear duplicados si había rondas anteriores
    const { data: allQFRounds } = await supabase
      .from("rounds")
      .select("id")
      .eq("category_id", categoryId)
      .eq("phase", "quarterfinal")
      .order("round_number")

    const allQFRoundIds = (allQFRounds ?? []).map((r: any) => r.id)

    let existingSeries: { id: string } | null = null
    if (allQFRoundIds.length > 0) {
      const { data: existingSeriesRows } = await supabase
        .from("series")
        .select("id")
        .in("round_id", allQFRoundIds)
        .or(`and(home_team_id.eq.${homeTeamId},away_team_id.eq.${awayTeamId}),and(home_team_id.eq.${awayTeamId},away_team_id.eq.${homeTeamId})`)
        .limit(1)
      existingSeries = (existingSeriesRows?.[0] as { id: string }) ?? null
    }

    if (existingSeries) {
      // Update schedule only (no pasa por la regla de creación)
      const { error: updateError } = await supabase
        .from("series")
        .update({
          scheduled_date: scheduledDate,
          scheduled_time: scheduledTime,
        })
        .eq("id", (existingSeries as any).id)

      if (updateError) return { success: false, error: updateError.message }

      revalidatePath("/panel-liga")
      revalidatePath("/ligas-invierno-verano", "layout")
      revalidatePath("/")
      return { success: true, seriesId: (existingSeries as any).id }
    }

    // Partido nuevo: solo si corresponde (fase regular terminada, tabla completa, par del cuadro).
    const creationError = await validateNewPlayoffMatch(supabase, categoryId, "quarterfinal", homeTeamId, awayTeamId)
    if (creationError) return { success: false, error: creationError }

    // Round de cuartos de la categoría (use order + first to handle duplicates)
    const roundId = (allQFRounds as any[] | null)?.[0]?.id ?? (await createQuarterRound(supabase, categoryId))
    if (typeof roundId !== "string") return roundId

    const { data: newSeries, error: seriesError } = await supabase
      .from("series")
      .insert({
        round_id: roundId,
        category_id: categoryId,
        home_team_id: homeTeamId,
        away_team_id: awayTeamId,
        scheduled_date: scheduledDate,
        scheduled_time: scheduledTime,
        status: "scheduled",
        is_general_walkover: false,
      })
      .select("id")
      .single()

    if (seriesError || !newSeries) {
      return { success: false, error: seriesError?.message ?? "Error al crear la serie" }
    }

    revalidatePath("/panel-liga")
    revalidatePath("/ligas-invierno-verano", "layout")
    revalidatePath("/")
    return { success: true, seriesId: (newSeries as any).id }
  } catch (e) {
    console.error("No se pudo crear el partido de cuartos", e)
    return { success: false, error: "No se pudo guardar el partido. Revisá la conexión y probá de nuevo." }
  }
}

// phase_round_numbers: semifinal=101, final=102, third_place=103
const PHASE_CONFIG: Record<"semifinal" | "final" | "third_place", { roundNumber: number; name: string }> = {
  semifinal: { roundNumber: 101, name: "Semifinal" },
  final: { roundNumber: 102, name: "Final" },
  third_place: { roundNumber: 103, name: "Tercer y Cuarto Puesto" },
}

// La fase llega del cliente: se valida en runtime para que un valor inválido
// dé un mensaje legible y no un TypeError al buscar la configuración de la ronda.
const upsertPhaseSchema = z.enum(["semifinal", "final", "third_place", "placement"])
const UPSERT_PLAYOFF_ERROR = "No se pudo guardar el cruce. Revisá la conexión y probá de nuevo."

const DUPLICATE_PHASE_ERROR: Record<"final" | "third_place", string> = {
  final: "Ya hay una final cargada en esta categoría.",
  third_place: "Ya hay un 3.er puesto cargado en esta categoría.",
}

export async function upsertPlayoffSeries(params: {
  categoryId: string
  phase: "semifinal" | "final" | "third_place" | "placement"
  // Solo en "placement": grupo de puestos (un partido o un triangular).
  placement?: { fromPosition: number; size: 2 | 3 }
  homeTeamId: string
  awayTeamId: string
  scheduledDate: string | null
  scheduledTime: string | null
  existingSeriesId?: string
}): Promise<{ success: boolean; seriesId?: string; error?: string }> {
  const authClient = await createClient()
  const {
    data: { user },
  } = await authClient.auth.getUser()
  if (!isAdminUser(user)) {
    return { success: false, error: "No autorizado" }
  }

  const phaseParsed = upsertPhaseSchema.safeParse(params?.phase)
  if (!phaseParsed.success) {
    return { success: false, error: "La fase del partido no es válida." }
  }
  const phase = phaseParsed.data
  const { categoryId, placement, homeTeamId, awayTeamId, scheduledDate, scheduledTime, existingSeriesId } = params
  const supabase = createAdminClient()

  try {
    if (phase === "placement" && !existingSeriesId) {
      const placementError = validatePlacementSpec(placement)
      if (placementError) return { success: false, error: placementError }
    }

    // Una serie existente solo cambia de fecha (abajo); los equipos se validan al crearla.
    if (!existingSeriesId) {
      const teamsError = await validateNewPlayoffSeries(supabase, categoryId, homeTeamId, awayTeamId)
      if (teamsError) return { success: false, error: teamsError }
    }

    // Una sola final y un solo 3.er puesto por categoría, en todos los formatos:
    // crear otra con un par de equipos distinto se rechaza (el mismo par solo
    // reprograma la que ya está, más abajo).
    if (!existingSeriesId && (phase === "final" || phase === "third_place")) {
      const { data: sameRows, error: sameError } = await supabase
        .from("series")
        .select("id, home_team_id, away_team_id, rounds!inner(phase)")
        .eq("category_id", categoryId)
        .eq("rounds.phase", phase)
      if (sameError) return { success: false, error: "No se pudieron leer los partidos cargados. Probá de nuevo." }
      const samePair = (r: { home_team_id: string; away_team_id: string }) =>
        (r.home_team_id === homeTeamId && r.away_team_id === awayTeamId) ||
        (r.home_team_id === awayTeamId && r.away_team_id === homeTeamId)
      const rows = (sameRows ?? []) as Array<{ home_team_id: string; away_team_id: string }>
      if (rows.length > 0 && !rows.some(samePair)) {
        return { success: false, error: DUPLICATE_PHASE_ERROR[phase] }
      }
    }

    if (existingSeriesId) {
      // Validate that the series actually belongs to this category AND this phase
      const { data: seriesCheck } = await supabase
        .from("series")
        .select("category_id, rounds!inner(phase)")
        .eq("id", existingSeriesId)
        .maybeSingle()

      if (!seriesCheck) {
        return { success: false, error: "Serie no encontrada" }
      }
      if ((seriesCheck as any).category_id !== categoryId) {
        return { success: false, error: "La serie no pertenece a esta categoría" }
      }
      if ((seriesCheck as any).rounds?.phase !== phase) {
        return { success: false, error: `Error de datos: la serie pertenece a la fase "${(seriesCheck as any).rounds?.phase}", no a "${phase}". Revisá los datos en Supabase.` }
      }

      const { error } = await supabase
        .from("series")
        .update({ scheduled_date: scheduledDate, scheduled_time: scheduledTime })
        .eq("id", existingSeriesId)
        .eq("category_id", categoryId)
      if (error) return { success: false, error: error.message }
      revalidatePath("/panel-liga")
      revalidatePath("/ligas-invierno-verano", "layout")
      revalidatePath("/")
      return { success: true, seriesId: existingSeriesId }
    }

    // Los partidos por puesto son una ronda por grupo (round_number según el
    // puesto de arranque); las demás fases tienen una sola ronda.
    const cfg =
      phase === "placement" && placement
        ? { roundNumber: placementRoundNumber(placement.fromPosition), name: placementLabel(placement.fromPosition, placement.size) }
        : PHASE_CONFIG[phase as keyof typeof PHASE_CONFIG]
    // Use limit(1) instead of maybeSingle() to handle duplicate rounds gracefully
    const findRound = async () => {
      let roundQuery = supabase
        .from("rounds")
        .select("id, name")
        .eq("category_id", categoryId)
        .eq("phase", phase)
      if (phase === "placement") roundQuery = roundQuery.eq("round_number", cfg.roundNumber)
      const { data } = await roundQuery.order("round_number").limit(1)
      return ((data as Array<{ id: string; name?: string | null }> | null)?.[0]) ?? null
    }

    let existingRound = await findRound()

    // Check if a series for this pair already exists: solo cambia día y hora y
    // no pasa por la regla de creación.
    // Los partidos por puesto se buscan en todas las rondas de puestos de la
    // categoría (no solo la del grupo actual), como cuartos: así no se duplica
    // el partido si el grupo cambió de nombre o de puesto de arranque.
    let pairRoundIds: string[] = existingRound ? [existingRound.id] : []
    if (phase === "placement") {
      const { data: placementRounds, error: placementRoundsError } = await supabase
        .from("rounds")
        .select("id")
        .eq("category_id", categoryId)
        .eq("phase", "placement")
      if (placementRoundsError) return { success: false, error: UPSERT_PLAYOFF_ERROR }
      pairRoundIds = (placementRounds ?? []).map((r: any) => r.id)
    }
    if (pairRoundIds.length > 0) {
      const { data: existingSeriesRows } = await supabase
        .from("series")
        .select("id")
        .in("round_id", pairRoundIds)
        .or(`and(home_team_id.eq.${homeTeamId},away_team_id.eq.${awayTeamId}),and(home_team_id.eq.${awayTeamId},away_team_id.eq.${homeTeamId})`)
        .limit(1)
      const existingSeries = existingSeriesRows?.[0] ?? null
      if (existingSeries) {
        await supabase.from("series").update({ scheduled_date: scheduledDate, scheduled_time: scheduledTime }).eq("id", (existingSeries as any).id)
        revalidatePath("/panel-liga")
        revalidatePath("/ligas-invierno-verano", "layout")
        revalidatePath("/")
        return { success: true, seriesId: (existingSeries as any).id }
      }
    }

    // Partido nuevo: solo si corresponde (fase regular terminada, tabla completa, par del cuadro).
    const creationError = await validateNewPlayoffMatch(supabase, categoryId, phase, homeTeamId, awayTeamId)
    if (creationError) return { success: false, error: creationError }

    let roundId: string
    if (existingRound) {
      roundId = existingRound.id
    } else {
      const { data: newRound, error: roundError } = await supabase
        .from("rounds")
        .insert({ category_id: categoryId, phase, round_number: cfg.roundNumber, name: cfg.name, status: "scheduled" })
        .select("id")
        .single()
      if (isCheckViolation(roundError) && phase === "placement") {
        return { success: false, error: MIGRATION_021_MESSAGE }
      }
      if (roundError?.code === "23505") {
        // Otra carga creó la misma ronda a la vez (unique categoría+fase+número): se usa esa.
        existingRound = await findRound()
        if (!existingRound) return { success: false, error: roundError.message ?? "Error al crear la ronda" }
        roundId = existingRound.id
      } else {
        if (roundError || !newRound) return { success: false, error: roundError?.message ?? "Error al crear la ronda" }
        roundId = (newRound as any).id
      }
    }

    // La ronda por puesto puede haberse creado con otro nombre (por ejemplo,
    // cuando era un partido y ahora es un triangular): se deja con el del grupo actual.
    if (phase === "placement" && existingRound && existingRound.name !== cfg.name) {
      const { error: renameError } = await supabase.from("rounds").update({ name: cfg.name }).eq("id", roundId)
      if (renameError) console.error("No se pudo actualizar el nombre de la ronda por puesto", renameError)
    }

    const { data: newSeries, error: seriesError } = await supabase
      .from("series")
      .insert({
        round_id: roundId,
        category_id: categoryId,
        home_team_id: homeTeamId,
        away_team_id: awayTeamId,
        scheduled_date: scheduledDate,
        scheduled_time: scheduledTime,
        status: "scheduled",
        is_general_walkover: false,
      })
      .select("id")
      .single()

    if (seriesError || !newSeries) return { success: false, error: seriesError?.message ?? "Error al crear la serie" }
    revalidatePath("/panel-liga")
    revalidatePath("/ligas-invierno-verano", "layout")
    revalidatePath("/")
    return { success: true, seriesId: (newSeries as any).id }
  } catch (e) {
    console.error("No se pudo guardar el cruce de la fase final", e)
    return { success: false, error: UPSERT_PLAYOFF_ERROR }
  }
}

const playoffFormatSchema = z.object({
  categoryId: z.string().uuid(),
  format: z.enum(PLAYOFF_FORMATS).nullable(),
  placementMode: z.enum(PLACEMENT_MODES),
})

// Formato de la fase final de una categoría (null = automático). No toca los
// cruces ya cargados (series). Si el formato cambia de verdad, borra los
// horarios de cruce de la categoría (playoff_slot_schedules): su `match_number`
// significa otro cruce en cada formato. Cambiar solo `placement_mode` no cuenta.
export async function setCategoryPlayoffFormat(params: {
  categoryId: string
  format: PlayoffFormat | null
  placementMode: PlacementMode
}): Promise<{ success: boolean; error?: string; clearedSlotSchedules?: number; warning?: string }> {
  const authClient = await createClient()
  const {
    data: { user },
  } = await authClient.auth.getUser()
  if (!isAdminUser(user)) {
    return { success: false, error: "No autorizado" }
  }

  const parsed = playoffFormatSchema.safeParse(params)
  if (!parsed.success) return { success: false, error: "Los datos del formato no son válidos." }
  const { categoryId, format, placementMode } = parsed.data

  try {
    const supabase = createAdminClient()

    const { data: before, error: readError } = await supabase
      .from("categories")
      .select("playoff_format")
      .eq("id", categoryId)
      .maybeSingle()
    if (isMissingColumnError(readError)) return { success: false, error: MIGRATION_021_MESSAGE }
    if (readError) return { success: false, error: "No se pudo guardar el formato. Probá de nuevo." }

    // Un formato nuevo que pide más equipos de los que hay no se puede armar:
    // se rechaza antes de guardar nada (ni borrar horarios). Solo cuenta cuando
    // el formato cambia y la categoría ya tiene fixture regular (equipos
    // definidos); si no se pudo leer, no se escribe.
    const savedFormat = parsePlayoffFormat(before?.playoff_format) ?? null
    if (format && format !== savedFormat) {
      const { data: regularRounds, error: roundsError } = await supabase
        .from("rounds")
        .select("id")
        .eq("category_id", categoryId)
        .eq("phase", "regular")
        .limit(1)
      if (roundsError || !regularRounds) return { success: false, error: "No se pudo guardar el formato. Probá de nuevo." }
      if (regularRounds.length > 0) {
        const { data: activeTeams, error: teamsError } = await supabase
          .from("teams")
          .select("id")
          .eq("category_id", categoryId)
          .eq("active", true)
        if (teamsError || !activeTeams) return { success: false, error: "No se pudo guardar el formato. Probá de nuevo." }
        if (formatNeedsMoreTeams({ format, savedFormat, teamCount: activeTeams.length, hasRegularFixture: true })) {
          return {
            success: false,
            error: `Este formato necesita ${BRACKET_SIZE[format]} equipos y la categoría tiene ${activeTeams.length}. Elegí otro formato.`,
          }
        }
      }
    }

    const { data, error } = await supabase
      .from("categories")
      .update({ playoff_format: format, placement_mode: placementMode })
      .eq("id", categoryId)
      .select("id")

    if (isMissingColumnError(error)) return { success: false, error: MIGRATION_021_MESSAGE }
    // Sin la migración 023 el CHECK de playoff_format no conoce 'quarterfinal_7'.
    if (isCheckViolation(error) && format === "quarterfinal_7") return { success: false, error: MIGRATION_023_MESSAGE }
    if (error) return { success: false, error: "No se pudo guardar el formato. Probá de nuevo." }
    if (!data || data.length === 0) return { success: false, error: "No se encontró la categoría." }

    let clearedSlotSchedules = 0
    let warning: string | undefined
    if (before && (before.playoff_format ?? null) !== format) {
      const { data: cleared, error: clearError } = await supabase
        .from("playoff_slot_schedules")
        .delete()
        .eq("category_id", categoryId)
        .select("id")
      if (clearError && !isMissingTableError(clearError)) {
        console.error("No se pudieron borrar los horarios de cruce al cambiar el formato", clearError)
        warning = "El formato se guardó, pero no se pudieron borrar los horarios de cruce cargados: revisalos."
      } else {
        clearedSlotSchedules = cleared?.length ?? 0
      }
    }

    revalidatePath("/panel-liga")
    revalidatePath("/ligas-invierno-verano", "layout")
    revalidatePath("/")
    return { success: true, clearedSlotSchedules, warning }
  } catch (e) {
    console.error("No se pudo guardar el formato de la fase final", e)
    return { success: false, error: "No se pudo guardar el formato. Probá de nuevo." }
  }
}

// Horarios de cruce (migración 022) para el panel. Sin la tabla devuelve [].
export async function getPlayoffSlotSchedulesForAdmin(categoryId: string): Promise<PlayoffSlotSchedule[]> {
  const authClient = await createClient()
  const {
    data: { user },
  } = await authClient.auth.getUser()
  if (!isAdminUser(user)) return []

  const { data, error } = await createAdminClient()
    .from("playoff_slot_schedules")
    .select("phase, match_number, scheduled_date, scheduled_time")
    .eq("category_id", categoryId)
  if (error || !data) return []
  return data.flatMap((row) => {
    const phase = SLOT_PHASES.find((p): p is SlotPhase => p === row.phase)
    if (!phase) return []
    return [{
      phase,
      matchNumber: row.match_number,
      scheduledDate: row.scheduled_date,
      scheduledTime: row.scheduled_time ? row.scheduled_time.slice(0, 5) : null,
    }]
  })
}

// Día y hora de un cruce de la fase final antes de conocer los rivales
// (playoff_slot_schedules, migración 022). Fecha y hora null borran el horario.
export async function setPlayoffSlotSchedule(params: {
  categoryId: string
  phase: SlotPhase
  matchNumber: number
  scheduledDate: string | null
  scheduledTime: string | null
}): Promise<{ success: boolean; error?: string }> {
  const authClient = await createClient()
  const {
    data: { user },
  } = await authClient.auth.getUser()
  if (!isAdminUser(user)) {
    return { success: false, error: "No autorizado" }
  }

  const parsed = slotScheduleInputSchema.safeParse(params)
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Los datos del horario no son válidos." }
  }
  const { categoryId, phase, matchNumber, scheduledDate, scheduledTime } = parsed.data
  const SAVE_ERROR = "No se pudo guardar el horario del cruce. Probá de nuevo."

  try {
    const supabase = createAdminClient()
    const { error } =
      scheduledDate === null && scheduledTime === null
        ? await supabase
            .from("playoff_slot_schedules")
            .delete()
            .eq("category_id", categoryId)
            .eq("phase", phase)
            .eq("match_number", matchNumber)
        : await supabase.from("playoff_slot_schedules").upsert(
            {
              category_id: categoryId,
              phase,
              match_number: matchNumber,
              scheduled_date: scheduledDate,
              scheduled_time: scheduledTime,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "category_id,phase,match_number" },
          )

    if (isMissingTableError(error)) return { success: false, error: MIGRATION_022_MESSAGE }
    if (error) {
      console.error("No se pudo guardar el horario del cruce", error)
      return { success: false, error: SAVE_ERROR }
    }

    revalidatePath("/panel-liga")
    revalidatePath("/ligas-invierno-verano", "layout")
    revalidatePath("/")
    return { success: true }
  } catch (e) {
    console.error("No se pudo guardar el horario del cruce", e)
    return { success: false, error: SAVE_ERROR }
  }
}

// Decisión del club (2026-12-03): "Dar por terminada la fase regular" cancela
// todas las series regulares de la categoría que quedaron sin resultado. No se
// puede cerrar sin series o sin ningún resultado (lib/playoffs/closeRegularPhase.ts).
// Una serie cancelada no suma en la tabla; si después se carga su resultado
// (Resultados), vuelve a completed y cuenta de nuevo.
export async function closeRegularPhase(
  categoryId: string,
): Promise<{ success: boolean; cancelled: number; error?: string }> {
  const authClient = await createClient()
  const {
    data: { user },
  } = await authClient.auth.getUser()
  if (!isAdminUser(user)) {
    return { success: false, cancelled: 0, error: "No autorizado" }
  }

  if (!isUuid(categoryId)) return { success: false, cancelled: 0, error: "La categoría no es válida." }
  const supabase = createAdminClient()

  try {
    const { data: rows, error: readError } = await supabase
      .from("series")
      .select("id, status, rounds!inner(phase)")
      .eq("category_id", categoryId)
      .eq("rounds.phase", "regular")
    if (readError) {
      console.error("closeRegularPhase: error leyendo las series regulares", categoryId, readError)
      return { success: false, cancelled: 0, error: "No se pudieron leer las series. Probá de nuevo." }
    }
    const plan = planCloseRegularPhase((rows ?? []) as Array<{ id: string; status: string }>)
    if (!plan.canClose) return { success: false, cancelled: 0, error: plan.reason ?? "No se puede cerrar." }

    // Se filtra otra vez por estado: una serie que se cargó mientras tanto no se pisa.
    const { data: updated, error: updateError } = await supabase
      .from("series")
      .update({ status: "cancelled" })
      .in("id", plan.toCancel)
      .in("status", ["scheduled", "rescheduled", "in_progress"])
      .select("id")
    if (updateError) {
      console.error("closeRegularPhase: error cancelando las series", categoryId, updateError)
      return { success: false, cancelled: 0, error: "No se pudieron cancelar las series. Probá de nuevo." }
    }
    const cancelled = (updated ?? []).length

    try {
      await recalculateAndPersistStandings(categoryId)
    } catch (e) {
      console.error("closeRegularPhase: error recalculando la tabla", categoryId, e)
      revalidatePath("/panel-liga")
      revalidatePath("/ligas-invierno-verano", "layout")
      revalidatePath("/")
      return {
        success: false,
        cancelled,
        error: `${cancelled === 1 ? "Se canceló 1 serie" : `Se cancelaron ${cancelled} series`}, pero no se pudo recalcular la tabla. Recalculala desde Resultados («Recalcular tabla»).`,
      }
    }

    revalidatePath("/panel-liga")
    revalidatePath("/ligas-invierno-verano", "layout")
    revalidatePath("/")
    return { success: true, cancelled }
  } catch (e) {
    console.error("closeRegularPhase: error inesperado", categoryId, e)
    return { success: false, cancelled: 0, error: "No se pudo dar por terminada la fase regular. Probá de nuevo." }
  }
}

export async function recalculateStandingsForCategory(
  categoryId: string,
): Promise<{ success: boolean; error?: string }> {
  const authClient = await createClient()
  const {
    data: { user },
  } = await authClient.auth.getUser()
  if (!isAdminUser(user)) {
    return { success: false, error: "No autorizado" }
  }

  try {
    await recalculateAndPersistStandings(categoryId)
    revalidatePath("/panel-liga")
    revalidatePath("/ligas-invierno-verano", "layout")
    revalidatePath("/")
    return { success: true }
  } catch (e) {
    return { success: false, error: String(e) }
  }
}

export async function updateSeriesSchedule(
  seriesId: string,
  date: string,
  time: string,
): Promise<{ success: boolean; error?: string }> {
  const authClient = await createClient()
  const {
    data: { user },
  } = await authClient.auth.getUser()
  if (!isAdminUser(user)) {
    return { success: false, error: "No autorizado" }
  }

  const supabase = createAdminClient()

  try {
    const { data: current, error: readError } = await supabase
      .from("series")
      .select(
        "scheduled_date, scheduled_time, original_scheduled_date, original_scheduled_time, status",
      )
      .eq("id", seriesId)
      .maybeSingle()

    if (readError) {
      return { success: false, error: "No se pudo leer la serie. Probá de nuevo." }
    }
    if (!current) return { success: false, error: "Serie no encontrada" }

    // Sin día u hora queda null (nunca una hora por defecto); cargar el día o la
    // hora por primera vez no cuenta como reprogramación.
    const update = resolveScheduleChange(current as any, { date, time })

    const { error: writeError } = await supabase.from("series").update(update).eq("id", seriesId)
    if (writeError) {
      return { success: false, error: "No se pudo guardar el día y la hora. Probá de nuevo." }
    }

    revalidatePath("/panel-liga")
    revalidatePath("/ligas-invierno-verano", "layout")
    revalidatePath("/")
    return { success: true }
  } catch (e) {
    return { success: false, error: String(e) }
  }
}

// ——— Cierre de temporada (Sprint L4) ———

export type AdminTournament = {
  id: string
  name: string
  season: number
  status: "active" | "finished" | "upcoming"
}

export async function getAdminActiveTournament(): Promise<AdminTournament | null> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!isAdminUser(user)) return null

  const { data } = await supabase
    .from("tournaments")
    .select("id, name, season, status")
    .eq("status", "active")
    .limit(1)
    .single()

  return data ? (data as AdminTournament) : null
}

// Categorías cuya final todavía no tiene resultado cargado — bloquean el
// cierre. Una categoría cuenta como lista cuando su ronda "final" tiene una
// serie "completed" o "walkover".
export async function getMissingFinalsForTournament(tournamentId: string): Promise<string[]> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!isAdminUser(user)) return []

  const { data: categories } = await supabase
    .from("categories")
    .select("id, name")
    .eq("tournament_id", tournamentId)
    .order("sort_order")

  const categoryRows = (categories ?? []) as { id: string; name: string }[]
  const missing: string[] = []

  for (const category of categoryRows) {
    const { data: rounds } = await supabase
      .from("rounds")
      .select("series(status)")
      .eq("category_id", category.id)
      .eq("phase", "final")

    const finalSeriesStatuses = ((rounds ?? []) as { series: { status: string }[] | null }[]).flatMap(
      (r) => (r.series ?? []).map((s) => s.status),
    )
    if (!isCategoryReadyToClose(finalSeriesStatuses)) missing.push(category.name)
  }

  return missing
}

export async function closeTournament(
  tournamentId: string,
): Promise<{ success: boolean; error?: string }> {
  const authClient = await createClient()
  const {
    data: { user },
  } = await authClient.auth.getUser()
  if (!isAdminUser(user)) {
    return { success: false, error: "No autorizado" }
  }

  const missing = await getMissingFinalsForTournament(tournamentId)
  if (missing.length > 0) {
    return { success: false, error: `Faltan finales por cargar en: ${missing.join(", ")}` }
  }

  const supabase = createAdminClient()
  const { error } = await supabase
    .from("tournaments")
    .update({ status: "finished" })
    .eq("id", tournamentId)

  if (error) {
    return { success: false, error: "No se pudo cerrar la temporada" }
  }

  revalidatePath("/panel-liga")
  revalidatePath("/ligas-invierno-verano", "layout")
  // El tablero "En juego" de la home deja de mostrar la liga cerrada.
  revalidatePath("/")
  return { success: true }
}

// ——— Fotos de premiación (Sprint L6) ———

export type AdminTournamentOption = {
  id: string
  name: string
  season: number
  status: "active" | "finished" | "upcoming"
}

export type AdminCategoryOption = {
  id: string
  name: string
}

export async function getTournamentsForPhotoAdmin(): Promise<AdminTournamentOption[]> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!isAdminUser(user)) return []

  const tournaments = await getAllTournaments()
  return tournaments.map((t) => ({ id: t.id, name: t.name, season: t.season, status: t.status }))
}

export async function getCategoriesForPhotoAdmin(tournamentId: string): Promise<AdminCategoryOption[]> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!isAdminUser(user)) return []

  const categories = await getCategoriesForTournament(tournamentId)
  return categories.map((c) => ({ id: c.id, name: c.name }))
}

export async function getPhotosForAdmin(
  tournamentId: string,
  categoryId: string | null,
): Promise<TournamentPhoto[]> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!isAdminUser(user)) return []

  return getPhotos(tournamentId, categoryId)
}

export async function uploadTournamentPhotos(
  formData: FormData,
): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!isAdminUser(user)) {
    return { success: false, error: "No autorizado" }
  }

  // tournamentId entra en la ruta del storage: tiene que ser un uuid.
  const tournamentId = formData.get("tournamentId")
  if (!tournamentId) return { success: false, error: "Falta la temporada" }
  if (!isUuid(tournamentId)) return { success: false, error: "Temporada inválida" }

  const categoryIdRaw = formData.get("categoryId")
  if (categoryIdRaw && !isUuid(categoryIdRaw)) return { success: false, error: "Categoría inválida" }
  const categoryId: string | null = categoryIdRaw ? categoryIdRaw : null
  const caption = (formData.get("caption") as string | null) || null
  const files = formData.getAll("files").filter((f): f is File => f instanceof File && f.size > 0)

  if (files.length === 0) return { success: false, error: "Elegí al menos una foto" }

  // Se validan todas antes de subir ninguna: una inválida no deja el lote a medias.
  for (const file of files) {
    const invalid = await validatePhotoFile(file)
    if (invalid) return { success: false, error: `${file.name}: ${invalid}` }
  }

  for (const file of files) {
    const result = await addPhoto({ tournamentId, categoryId, file, caption })
    if (!result.success) return result
  }

  revalidatePath("/panel-parque")
  revalidatePath("/ligas-invierno-verano", "layout")
  revalidatePath("/")
  return { success: true }
}

export async function deleteTournamentPhoto(id: string): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!isAdminUser(user)) {
    return { success: false, error: "No autorizado" }
  }

  const result = await deletePhoto(id)
  if (result.success) {
    revalidatePath("/panel-parque")
    revalidatePath("/ligas-invierno-verano", "layout")
    revalidatePath("/")
  }
  return result
}

export async function reorderTournamentPhotos(
  orderedIds: string[],
): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!isAdminUser(user)) {
    return { success: false, error: "No autorizado" }
  }

  const result = await reorderPhotos(orderedIds)
  if (result.success) {
    revalidatePath("/panel-parque")
    revalidatePath("/ligas-invierno-verano", "layout")
    revalidatePath("/")
  }
  return result
}
