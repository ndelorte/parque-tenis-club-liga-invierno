// Lectura en el servidor de lo que hace falta para decidir si un partido de
// fase final nuevo se puede crear (ver matchCreation.ts). Recibe el cliente de
// Supabase; devuelve un mensaje legible si alguna lectura falla.

import { parsePlacementMode, parsePlayoffFormat } from "./generateProvisionalBracket"
import type { CreationContext } from "./matchCreation"

type Client = { from: (table: string) => any } // eslint-disable-line @typescript-eslint/no-explicit-any

export const CREATION_READ_ERROR = "No se pudo verificar si el partido se puede crear. Probá de nuevo."

export async function loadCreationContext(
  supabase: Client,
  categoryId: string,
): Promise<{ context: CreationContext } | { error: string }> {
  const [roundsRes, teamsRes, standingsRes, categoryRes] = await Promise.all([
    supabase
      .from("rounds")
      .select("id, phase, series(id, status, home_team_id, away_team_id, winner_team_id)")
      .eq("category_id", categoryId),
    supabase.from("teams").select("id, name").eq("category_id", categoryId).eq("active", true),
    supabase
      .from("standings_snapshot")
      .select("team_id, position, teams(id, name)")
      .eq("category_id", categoryId)
      .order("position"),
    // select("*") por si la migración 021 todavía no está corrida.
    supabase.from("categories").select("*").eq("id", categoryId).maybeSingle(),
  ])
  if (roundsRes.error || teamsRes.error || standingsRes.error || categoryRes.error) {
    return { error: CREATION_READ_ERROR }
  }
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const category = categoryRes.data as any
  return {
    context: {
      rounds: ((roundsRes.data ?? []) as any[]).map((r) => ({ phase: r.phase, series: r.series ?? [] })),
      teams: ((teamsRes.data ?? []) as any[]).map((t) => ({ id: t.id, name: t.name })),
      standings: ((standingsRes.data ?? []) as any[]).map((row) => ({
        teamId: row.team_id,
        teamName: row.teams?.name ?? "Equipo",
        position: row.position,
      })),
      playoffFormat: parsePlayoffFormat(category?.playoff_format) ?? null,
      placementMode: parsePlacementMode(category?.placement_mode),
    },
  }
  /* eslint-enable @typescript-eslint/no-explicit-any */
}
