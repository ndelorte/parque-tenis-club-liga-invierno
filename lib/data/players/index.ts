// Server-only: lecturas públicas de jugadores (cliente anónimo). Nunca leer
// player_private desde acá.
import { isMissingColumnError } from "@/lib/playoffs/migration021"
import { isMissingTableError } from "@/lib/playoffs/migration022"
import { createPublicClient } from "@/lib/supabase/public"

export interface PlayerBySlug {
  player: {
    id: string
    slug: string
    first_name: string
    last_name: string
    display_name: string
    active: boolean
  }
  // true: el slug pedido es de una ficha unida; `player` es la vigente y la URL
  // tiene que redirigir a `player.slug`.
  redirected: boolean
}

const COLUMNS = "id, slug, first_name, last_name, display_name, active"

const readError = (error: { code?: string }) => new Error(`No se pudo leer el jugador (${error.code || "sin código"}).`)

// null si no existe o si falta la migración 024. Una falla de lectura lanza: con null, la página
// respondería que el jugador no existe.
export async function getPlayerBySlug(slug: string): Promise<PlayerBySlug | null> {
  const supabase = createPublicClient()

  // La redirección va primero: la ficha unida sigue existiendo con su slug.
  const redirect = await supabase.from("player_redirects").select("new_player_id").eq("old_slug", slug).maybeSingle()
  if (redirect.error && !isMissingTableError(redirect.error)) throw readError(redirect.error)

  // Los tipos a mano no infieren columnas sueltas: se tipa acá.
  const target = redirect.data as { new_player_id: string } | null
  const query = supabase.from("players").select(COLUMNS)
  const { data, error } = await (target
    ? query.eq("id", target.new_player_id)
    : query.eq("slug", slug)
  ).maybeSingle()

  if (isMissingColumnError(error)) return null
  if (error) throw readError(error)
  return data ? { player: data as PlayerBySlug["player"], redirected: !!target } : null
}
