import type { SupabaseClient } from "@supabase/supabase-js"
import { normalizeDni } from "./normalizeDni"

// SEC-02a: ¿alguno de estos DNI ya está en una solicitud viva (pendiente o
// aprobada) de la misma edición y categoría? Corta el reenvío (doble toque,
// "no sé si se mandó") y llenar el panel con los mismos DNI. Una solicitud
// rechazada no cuenta: esa gente puede volver a anotarse.
//
// Devuelve "error" si falla la consulta: quien llama no deja pasar la
// inscripción a ciegas.
export async function hasLiveRegistrationWithDni(
  supabase: SupabaseClient,
  tournamentId: string,
  categoryId: string,
  dnis: ReadonlyArray<string>,
): Promise<boolean | "error"> {
  const clean = [...new Set(dnis.map(normalizeDni))]
  if (clean.length === 0) return false
  const { data, error } = await supabase
    .from("liga_registration_players")
    .select("id, liga_registrations!inner(tournament_id, category_id, status)")
    .in("dni", clean)
    .eq("liga_registrations.tournament_id", tournamentId)
    .eq("liga_registrations.category_id", categoryId)
    .in("liga_registrations.status", ["pending", "approved"])
    .limit(1)
  if (error) return "error"
  return (data ?? []).length > 0
}
