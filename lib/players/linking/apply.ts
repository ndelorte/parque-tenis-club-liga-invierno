// Escrituras de los scripts de mantenimiento (solo con --apply, cliente admin).
// Cada update vuelve a exigir el estado previo: no pisa nada puesto entretanto.

import type { SupabaseClient } from "@supabase/supabase-js"
import type { LinkChange } from "./plan"

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = SupabaseClient<any, any, any>

export const WALKOVER_BATCH_SIZE = 100

// Devuelve cuántas columnas se completaron de verdad.
export async function applyLinkChanges(
  db: Db,
  table: "mid_master_participants" | "interparque_players",
  changes: readonly LinkChange[],
): Promise<number> {
  let written = 0
  for (const c of changes) {
    const { data, error } = await db
      .from(table)
      .update({ [c.column]: c.playerId })
      .eq("id", c.rowId)
      .is(c.column, null)
      .select("id")
    if (error) throw new Error(`Error vinculando ${c.label} (van ${written} escritos): ${error.message}`)
    written += data?.length ?? 0
  }
  return written
}

const CIRCUITO_WALKOVER = { table: "circuito_matches", patch: { is_walkover: true, status: "walkover" } }
// Mid y Final Master: el status no cambia (las posiciones miran "played").
export const MASTER_WALKOVER = { table: "mid_master_matches", patch: { is_walkover: true } }

// Tandas de partidos con el mismo score, para exigirlo en el update.
export async function applyWalkovers(
  db: Db,
  matches: ReadonlyArray<{ id: string; score: string | null }>,
  target: { table: string; patch: Record<string, unknown> } = CIRCUITO_WALKOVER,
): Promise<string[]> {
  const byScore = new Map<string, string[]>()
  for (const m of matches) byScore.set(m.score!, [...(byScore.get(m.score!) ?? []), m.id])

  const updated: string[] = []
  for (const [score, ids] of byScore) {
    for (let i = 0; i < ids.length; i += WALKOVER_BATCH_SIZE) {
      const { data, error } = await db
        .from(target.table)
        .update(target.patch)
        .in("id", ids.slice(i, i + WALKOVER_BATCH_SIZE))
        .eq("score", score)
        .eq("is_walkover", false)
        .select("id")
      if (error) throw new Error(`Error al marcar WO (van ${updated.length} marcados): ${error.message}`)
      updated.push(...(data ?? []).map((r) => r.id as string))
    }
  }
  return updated
}
