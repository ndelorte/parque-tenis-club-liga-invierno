// Server-only: qué perfil tiene cada jugador, para enlazar los nombres del Circuito (J4).
import { cache } from "react"
import { cachedRead } from "@/lib/data/cachedRead"
import { fetchAllRows } from "@/lib/data/fetchAll"
import { isMissingColumnError } from "@/lib/playoffs/migration021"
import { profilesEnabled } from "@/lib/players/profiles/enabled"
import type { ProfileDirectory } from "@/lib/players/profiles/links"
import { createPublicClient } from "@/lib/supabase/public"

interface DirectoryRow {
  id: string
  slug: string
  display_name: string
}

async function readDirectory(): Promise<DirectoryRow[]> {
  const { data, error } = await fetchAllRows<DirectoryRow>((from, to) =>
    createPublicClient().from("players").select("id, slug, display_name").order("id").range(from, to),
  )
  if (isMissingColumnError(error)) return [] // sin la migración 024 no hay perfiles
  if (error || !data) throw new Error(`Error leyendo los jugadores: ${error?.message ?? "sin datos"}`)
  return data
}

const cachedDirectory = cachedRead("jugadores-perfiles", readDirectory)

/**
 * Nombre y dirección del perfil de cada jugador. Con los perfiles apagados, o si no se pudo leer,
 * null: los nombres quedan sin enlace y la página se ve igual. Apagados no consulta nada.
 */
export const getProfileDirectory = cache(async (): Promise<ProfileDirectory | null> => {
  if (!profilesEnabled()) return null
  try {
    const rows = await cachedDirectory()
    return new Map(rows.map((r) => [r.id, { slug: r.slug, name: r.display_name }]))
  } catch (error) {
    console.error("[players] getProfileDirectory:", error)
    return null
  }
})
