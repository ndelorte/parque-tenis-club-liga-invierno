import { createPublicClient } from "@/lib/supabase/public"
import { createAdminClient } from "@/lib/supabase/admin"
import type { StandingsRow, Team, Series, CourtMatch } from "@/lib/tournament/types"
import type { Database } from "@/lib/supabase/types"
import { calculateStandings } from "@/lib/tournament/calculateStandings"
import { sortStandings } from "@/lib/tournament/sortStandings"

type SnapshotRow = Database["public"]["Tables"]["standings_snapshot"]["Row"]
type TeamRow = Database["public"]["Tables"]["teams"]["Row"]
type RoundRow = Database["public"]["Tables"]["rounds"]["Row"]
type SeriesRow = Database["public"]["Tables"]["series"]["Row"]
type CourtMatchRow = Database["public"]["Tables"]["court_matches"]["Row"]

type SnapshotWithTeam = SnapshotRow & { teams: TeamRow }

type ActiveTeamRow = Pick<TeamRow, "id" | "name" | "slug" | "category_id" | "captain_name" | "active">
type RegularRoundRow = Pick<RoundRow, "id">
type StandingsSeriesRow = Pick<
  SeriesRow,
  | "id"
  | "round_id"
  | "category_id"
  | "home_team_id"
  | "away_team_id"
  | "status"
  | "is_general_walkover"
  | "walkover_winner_team_id"
  | "winner_team_id"
>
type StandingsCourtMatchRow = Pick<
  CourtMatchRow,
  "id" | "series_id" | "court_number" | "score" | "is_court_walkover" | "winner_team_id"
>

export async function getStandingsSnapshot(categoryId: string): Promise<StandingsRow[]> {
  const supabase = createPublicClient()

  const { data, error } = await supabase
    .from("standings_snapshot")
    .select("*, teams(*)")
    .eq("category_id", categoryId)
    .order("position")

  if (error || !data) return []

  return (data as unknown as SnapshotWithTeam[]).map((row) => ({
    team_id: row.team_id,
    team: {
      id: row.teams.id,
      category_id: row.teams.category_id,
      name: row.teams.name,
      slug: row.teams.slug,
      captain_name: row.teams.captain_name ?? undefined,
      active: row.teams.active,
    },
    played: row.played,
    won: row.won,
    lost: row.lost,
    points: row.points,
    courts_won: row.courts_won,
    courts_lost: row.courts_lost,
    courts_diff: row.courts_diff,
    sets_won: row.sets_won,
    sets_lost: row.sets_lost,
    sets_diff: row.sets_diff,
    games_won: row.games_won,
    games_lost: row.games_lost,
    games_diff: row.games_diff,
    position: row.position,
  }))
}

// Recalcula y persiste la tabla de posiciones para una categoría.
// Usa admin client para bypassear RLS (operación de sistema, no de usuario).
export async function upsertStandingsSnapshot(
  categoryId: string,
  rows: StandingsRow[],
): Promise<void> {
  const supabase = createAdminClient()

  const payload = rows.map((row) => ({
    category_id: categoryId,
    team_id: row.team_id,
    played: row.played,
    won: row.won,
    lost: row.lost,
    points: row.points,
    courts_won: row.courts_won,
    courts_lost: row.courts_lost,
    courts_diff: row.courts_diff,
    sets_won: row.sets_won,
    sets_lost: row.sets_lost,
    sets_diff: row.sets_diff,
    games_won: row.games_won,
    games_lost: row.games_lost,
    games_diff: row.games_diff,
    position: row.position,
    updated_at: new Date().toISOString(),
  }))

  const { error } = await supabase
    .from("standings_snapshot")
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .upsert(payload as any, { onConflict: "category_id,team_id" })

  if (error) throw new Error(`Error al actualizar standings: ${error.message}`)
}

export async function recalculateAndPersistStandings(categoryId: string): Promise<void> {
  const supabase = createAdminClient()

  // COR-04: un error de lectura nunca puede terminar como "lista vacía" (la
  // tabla se escribiría en cero): se lanza y el llamador avisa.
  const { data: teamsData, error: teamsError } = await supabase
    .from("teams")
    .select("id, name, slug, category_id, captain_name, active")
    .eq("category_id", categoryId)
    .eq("active", true)
  if (teamsError) throw new Error(`Error leyendo equipos: ${teamsError.message}`)

  // Sin equipos activos no queda nada que mostrar: se limpian las filas viejas.
  if (!teamsData?.length) {
    await deleteStaleSnapshotRows(categoryId, [])
    return
  }

  const { data: regularRounds, error: roundsError } = await supabase
    .from("rounds")
    .select("id")
    .eq("category_id", categoryId)
    .eq("phase", "regular")
  if (roundsError) throw new Error(`Error leyendo fechas: ${roundsError.message}`)

  const regularRoundIds = ((regularRounds ?? []) as RegularRoundRow[]).map((r) => r.id)
  // Sin fechas regulares no se toca el snapshot: puede ser una edición vieja
  // cargada solo con su tabla. Al borrar un fixture, la tabla la limpia
  // clearStandingsSnapshot.
  if (!regularRoundIds.length) return

  const { data: seriesData, error: seriesError } = await supabase
    .from("series")
    .select("id, round_id, category_id, home_team_id, away_team_id, status, is_general_walkover, walkover_winner_team_id, winner_team_id")
    .in("round_id", regularRoundIds)
    .in("status", ["completed", "walkover"])
  if (seriesError) throw new Error(`Error leyendo series: ${seriesError.message}`)

  const typedSeriesData = (seriesData ?? []) as StandingsSeriesRow[]
  const seriesIds = typedSeriesData.map((s) => s.id)

  const { data: courtsData, error: courtsError } = seriesIds.length
    ? await supabase
        .from("court_matches")
        .select("id, series_id, court_number, score, is_court_walkover, winner_team_id")
        .in("series_id", seriesIds)
    : { data: [] as StandingsCourtMatchRow[], error: null }
  if (courtsError) throw new Error(`Error leyendo canchas: ${courtsError.message}`)

  const teams: Team[] = (teamsData as ActiveTeamRow[]).map((t) => ({
    id: t.id,
    name: t.name,
    slug: t.slug,
    category_id: t.category_id,
    captain_name: t.captain_name ?? undefined,
    active: t.active,
  }))

  const series: Series[] = typedSeriesData.map((s) => ({
    id: s.id,
    round_id: s.round_id,
    category_id: s.category_id,
    home_team_id: s.home_team_id,
    away_team_id: s.away_team_id,
    status: s.status,
    is_general_walkover: s.is_general_walkover,
    walkover_winner_team_id: s.walkover_winner_team_id ?? undefined,
    winner_team_id: s.winner_team_id ?? undefined,
  }))

  const courtMatches: CourtMatch[] = ((courtsData ?? []) as StandingsCourtMatchRow[]).map((cm) => ({
    id: cm.id,
    series_id: cm.series_id,
    court_number: cm.court_number as 1 | 2 | 3,
    score: cm.score ?? undefined,
    is_court_walkover: cm.is_court_walkover,
    winner_team_id: cm.winner_team_id ?? undefined,
  }))

  const rawStandings = calculateStandings(teams, series, courtMatches)
  const sorted = sortStandings(rawStandings, series, courtMatches)

  await upsertStandingsSnapshot(categoryId, sorted)

  // DAT-03: el snapshot es exactamente el recálculo; un equipo dado de baja no
  // puede conservar su fila vieja.
  await deleteStaleSnapshotRows(
    categoryId,
    sorted.map((row) => row.team_id),
  )
}

// Borra las filas del snapshot de la categoría que no están en `keepTeamIds`.
async function deleteStaleSnapshotRows(categoryId: string, keepTeamIds: string[]): Promise<void> {
  const supabase = createAdminClient()
  let stale = supabase.from("standings_snapshot").delete().eq("category_id", categoryId)
  if (keepTeamIds.length > 0) stale = stale.not("team_id", "in", `(${keepTeamIds.join(",")})`)
  const { error } = await stale
  if (error) throw new Error(`Error al limpiar la tabla: ${error.message}`)
}

// Borra el snapshot de posiciones de una categoría (por ejemplo al borrar su
// fixture para rehacerlo). Sin snapshot, la tabla pública se arma en cero desde
// los equipos. Lanza si falla el borrado.
export async function clearStandingsSnapshot(categoryId: string): Promise<void> {
  const supabase = createAdminClient()

  const { error } = await supabase.from("standings_snapshot").delete().eq("category_id", categoryId)

  if (error) throw new Error(`Error al limpiar standings: ${error.message}`)
}
