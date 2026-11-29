import type { SupabaseClient } from "@supabase/supabase-js"
import { normalizeDni } from "./normalizeDni"

// SEC-02a: ¿alguno de estos DNI ya está anotado de forma viva en la misma
// edición y categoría? Corta el reenvío (doble toque, "no sé si se mandó") y
// llenar el panel con los mismos DNI. Cuenta:
//  - solicitudes PENDIENTES: liga_registration_players (la solicitud es lo único que hay);
//  - equipos APROBADOS: el plantel real, o sea team_players activos de equipos
//    activos de la categoría, cruzados con player_private.dni. Ahí manda el
//    plantel y no la solicitud: las altas, bajas y correcciones de plantel
//    (RPC de la migración 016) no tocan liga_registration_players, así que
//    mirar la solicitud bloquearía a quien ya sacaron del equipo y dejaría
//    pasar a quien agregaron después de aprobar.
// Una solicitud rechazada o un jugador dado de baja no cuentan: esa gente puede
// volver a anotarse. La edición se filtra por tournament_id (pendientes) y por
// category_id (la categoría pertenece a una sola edición).
//
// Devuelve "error" si falla la consulta: quien llama no deja pasar la
// inscripción a ciegas. Los DNI nunca se devuelven ni se loguean: las consultas
// seleccionan solo ids.
export async function hasLiveRegistrationWithDni(
  supabase: SupabaseClient,
  tournamentId: string,
  categoryId: string,
  dnis: ReadonlyArray<string>,
): Promise<boolean | "error"> {
  const clean = [...new Set(dnis.map(normalizeDni))]
  if (clean.length === 0) return false

  const [pending, approved] = await Promise.all([
    hasPendingRegistrationWithDni(supabase, tournamentId, categoryId, clean),
    hasActiveTeamPlayerWithDni(supabase, categoryId, clean),
  ])
  if (pending === "error" || approved === "error") return "error"
  return pending || approved
}

async function hasPendingRegistrationWithDni(
  supabase: SupabaseClient,
  tournamentId: string,
  categoryId: string,
  dnis: string[],
): Promise<boolean | "error"> {
  const { data, error } = await supabase
    .from("liga_registration_players")
    .select("id, liga_registrations!inner(tournament_id, category_id, status)")
    .in("dni", dnis)
    .eq("liga_registrations.tournament_id", tournamentId)
    .eq("liga_registrations.category_id", categoryId)
    .eq("liga_registrations.status", "pending")
    .limit(1)
  if (error) return "error"
  return (data ?? []).length > 0
}

async function hasActiveTeamPlayerWithDni(
  supabase: SupabaseClient,
  categoryId: string,
  dnis: string[],
): Promise<boolean | "error"> {
  // El DNI vive en player_private (nunca en players): primero se buscan los
  // jugadores con esos DNI (solo player_id) y después si están en un plantel vivo.
  const { data: owners, error: ownersError } = await supabase.from("player_private").select("player_id").in("dni", dnis)
  if (ownersError) return "error"
  const playerIds = (owners ?? []).map((row: { player_id: string }) => row.player_id)
  if (playerIds.length === 0) return false

  const { data, error } = await supabase
    .from("team_players")
    .select("id, teams!inner(category_id, active)")
    .in("player_id", playerIds)
    .eq("active", true)
    .eq("teams.category_id", categoryId)
    .eq("teams.active", true)
    .limit(1)
  if (error) return "error"
  return (data ?? []).length > 0
}
