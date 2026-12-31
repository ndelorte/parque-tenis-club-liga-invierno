// Server-only: qué oculta un jugador de su perfil (migración 040, D9). Lectura pública.
import { isMissingTableError } from "@/lib/playoffs/migration022"
import { createPublicClient } from "@/lib/supabase/public"

export interface ProfileVisibility {
  record: boolean
  titles: boolean
}

/**
 * Sin fila, o sin la migración, se ve todo. Otro error se lanza: seguir mostraría lo que el
 * jugador pidió ocultar.
 */
export async function getProfileVisibility(playerId: string): Promise<ProfileVisibility> {
  const { data, error } = await createPublicClient()
    .from("player_profile_visibility")
    .select("show_record, show_titles")
    .eq("player_id", playerId)
    .maybeSingle()
  if (error && !isMissingTableError(error)) throw new Error(`No se pudo leer qué muestra el perfil (${error.code || "sin código"}).`)
  const row = data as { show_record: boolean; show_titles: boolean } | null
  return { record: row?.show_record ?? true, titles: row?.show_titles ?? true }
}
