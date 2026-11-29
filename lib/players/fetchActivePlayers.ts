import type { createAdminClient } from "@/lib/supabase/admin"
import { fetchAllRows } from "@/lib/data/fetchAll"

// COR-14: todos los jugadores activos (id y nombre), paginados. PostgREST corta
// cada consulta en 1000 filas sin avisar: sin paginar, el chequeo de "nombre
// parecido" deja de ver a los jugadores más allá de la fila 1000 y se crean
// fichas duplicadas que parten el ranking. Lanza si falla una página.
export type ActivePlayerRow = { id: string; display_name: string }

export async function fetchActivePlayers(supabase: ReturnType<typeof createAdminClient>): Promise<ActivePlayerRow[]> {
  const { data, error } = await fetchAllRows<ActivePlayerRow>((from, to) =>
    supabase.from("players").select("id, display_name").eq("active", true).order("id").range(from, to),
  )
  if (error || !data) throw new Error(`Error leyendo jugadores: ${error?.message ?? "sin datos"}`)
  return data
}
