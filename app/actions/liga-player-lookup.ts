"use server"

// Autocompletado de jugadores para la carga manual de inscripciones del panel.
// Devuelve DNI y fecha de nacimiento (datos privados de `player_private`), así
// que la guardia admin va en la primera sentencia (admin-guard.test.ts) y esta
// action solo la importa el panel, nunca el formulario público ni sus
// componentes. No se loguea nada: los DNI no pueden quedar en los logs.

import { z } from "zod"
import { isRequestFromAdmin } from "@/lib/auth/requireAdmin"
import { createAdminClient } from "@/lib/supabase/admin"
import { fetchAllRows } from "@/lib/data/fetchAll"
import {
  classifyLookupQuery,
  LOOKUP_LIMIT,
  LOOKUP_MAX_CHARS,
  matchPlayersByText,
  toLookupPlayer,
  type LookupPlayer,
  type LookupPlayerRow,
  type LookupPrivateRow,
} from "@/lib/liga/registration/playerLookup"

// `notice`: aviso para el organizador (por ahora, un DNI de un jugador dado de baja).
export type PlayerLookupResult = { success: true; players: LookupPlayer[]; notice?: string } | { success: false; error: string }

const NO_AUTH = "No autorizado"
const FAILED = "No pudimos buscar jugadores ahora."

const inputSchema = z.object({ query: z.string().max(LOOKUP_MAX_CHARS) })

const PLAYER_COLUMNS = "id, first_name, last_name, display_name"

export async function searchRegistrationPlayers(input: unknown): Promise<PlayerLookupResult> {
  if (!(await isRequestFromAdmin())) return { success: false, error: NO_AUTH }

  const parsed = inputSchema.safeParse(input)
  if (!parsed.success) return { success: false, error: "Lo escrito es demasiado largo." }
  const query = classifyLookupQuery(parsed.data.query)
  if (!query) return { success: true, players: [] }

  const supabase = createAdminClient()

  if (query.kind === "dni") {
    // El DNI es único en player_private. Ya viene validado (solo dígitos).
    const { data: priv, error: privError } = await supabase
      .from("player_private")
      .select("player_id, dni, birth_date")
      .eq("dni", query.dni)
      .limit(1)
    if (privError) return { success: false, error: FAILED }
    const owner = ((priv ?? []) as LookupPrivateRow[])[0]
    if (!owner) return { success: true, players: [] }

    const { data: players, error } = await supabase.from("players").select(`${PLAYER_COLUMNS}, active`).eq("id", owner.player_id).limit(1)
    if (error) return { success: false, error: FAILED }
    const row = ((players ?? []) as Array<LookupPlayerRow & { active: boolean }>)[0]
    if (!row) return { success: true, players: [] }
    // Un jugador dado de baja no se ofrece (no se le arma la inscripción), pero
    // el DNI sigue siendo suyo: se avisa, con solo el nombre, para que se
    // reactive o se unifiquen las fichas antes de aprobar.
    if (!row.active) {
      return {
        success: true,
        players: [],
        notice: `Este DNI es de ${row.display_name}, que está dado de baja. Reactivalo o unificá las fichas antes de aprobar la inscripción.`,
      }
    }
    return { success: true, players: [toLookupPlayer(row, owner)] }
  }

  // Por nombre: se traen los jugadores activos (paginados, PostgREST corta en
  // 1000) y se filtra en memoria con la normalización del panel. Así no se
  // arma ningún filtro con el texto escrito.
  const { data: all, error } = await fetchAllRows<LookupPlayerRow>((from, to) =>
    supabase.from("players").select(PLAYER_COLUMNS).eq("active", true).order("id").range(from, to),
  )
  if (error || !all) return { success: false, error: FAILED }

  const matches = matchPlayersByText(all, query.text, LOOKUP_LIMIT)
  if (matches.length === 0) return { success: true, players: [] }

  // Los ids salen de la propia base (uuid), no del texto del usuario.
  const { data: privs, error: privError } = await supabase
    .from("player_private")
    .select("player_id, dni, birth_date")
    .in(
      "player_id",
      matches.map((m) => m.id),
    )
  if (privError) return { success: false, error: FAILED }
  const privById = new Map(((privs ?? []) as LookupPrivateRow[]).map((p) => [p.player_id, p]))

  return { success: true, players: matches.map((row) => toLookupPlayer(row, privById.get(row.id) ?? null)) }
}
