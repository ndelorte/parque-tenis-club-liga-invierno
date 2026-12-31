import type { SupabaseClient } from "@supabase/supabase-js"
import { CIRCUITO_FORMAT_SPEC } from "@/lib/circuito/formatSpec"
import { selectDrawRule } from "@/lib/circuito/generateBracket"
import { MIGRATION_033_MESSAGE } from "@/lib/circuito/pendingMigrations"
import { usesRules2027 } from "@/lib/circuito/season"
import type { ZoneTieChoice } from "@/lib/circuito/zoneTable"
import type { TieZone } from "@/lib/circuito/zoneTies"
import { isMissingTableError } from "@/lib/playoffs/migration022"
import { createAdminClient } from "@/lib/supabase/admin"
import { createPublicClient } from "@/lib/supabase/public"

// Empates de zona que resolvió el organizador (S5, migración 033), de los torneos
// mensuales y de los Master de 2027.

type Owner = "category_id" | "master_category_id"

const TABLE = "circuito_zone_tie_choices"
// Los ids van en la dirección de la consulta: de a pocos, para no pasar el largo máximo.
const CHUNK = 40

/** Solo las categorías por zonas de 2027 en adelante pueden tener un empate que elegir. */
export function mayHaveTies(year: number, drawSize: number | null): boolean {
  const format = drawSize && usesRules2027(year) ? selectDrawRule(drawSize, CIRCUITO_FORMAT_SPEC)?.format : null
  return !!format && format !== "single_elimination"
}

/**
 * Lo elegido en cada categoría. Sin la migración, nada; cualquier otro error se lanza:
 * no se puede mostrar un empate "a definir" porque falló la lectura.
 */
export async function readTieChoices(
  owner: Owner,
  categoryIds: readonly string[],
  supabase: SupabaseClient = createPublicClient(),
): Promise<(categoryId: string) => ZoneTieChoice[]> {
  const chunks: string[][] = []
  for (let i = 0; i < categoryIds.length; i += CHUNK) chunks.push(categoryIds.slice(i, i + CHUNK))
  const results = await Promise.all(
    chunks.map((ids) => supabase.from(TABLE).select("category_id, master_category_id, tied_ids, picked_ids").in(owner, ids)),
  )
  const byCategory = new Map<string, ZoneTieChoice[]>()
  for (const { data, error } of results) {
    if (isMissingTableError(error)) return () => []
    if (error || !data) throw new Error(`No se pudieron leer los empates de zona (${error?.code || "sin código"}).`)
    for (const row of data as (Record<Owner, string | null> & { tied_ids: string[]; picked_ids: string[] })[]) {
      const id = row[owner]!
      byCategory.set(id, [...(byCategory.get(id) ?? []), { tiedIds: row.tied_ids, pickedIds: row.picked_ids }])
    }
  }
  return (categoryId) => byCategory.get(categoryId) ?? []
}

/** Lo elegido en una categoría. */
export async function readCategoryTieChoices(owner: Owner, categoryId: string, supabase?: SupabaseClient): Promise<ZoneTieChoice[]> {
  return (await readTieChoices(owner, [categoryId], supabase))(categoryId)
}

/** Guarda quién pasa en un empate. Pisa lo elegido antes para esa zona. */
export async function saveTieChoice(owner: Owner, categoryId: string, zone: TieZone, choice: ZoneTieChoice): Promise<void> {
  const { error } = await createAdminClient()
    .from(TABLE)
    .upsert(
      {
        [owner]: categoryId,
        zone,
        tied_ids: [...choice.tiedIds],
        picked_ids: [...choice.pickedIds],
        updated_at: new Date().toISOString(),
      },
      { onConflict: `${owner},zone` },
    )
  if (isMissingTableError(error)) throw new Error(MIGRATION_033_MESSAGE)
  if (error) {
    console.error("[circuito] no se guardó un empate de zona:", error.code || "sin código")
    throw new Error("No se pudo guardar quién pasa. No se cambió nada: probá de nuevo.")
  }
}

/** Al deshacer un sorteo: lo elegido era para esos partidos. */
export async function clearTieChoices(owner: Owner, categoryId: string): Promise<void> {
  const { error } = await createAdminClient().from(TABLE).delete().eq(owner, categoryId)
  if (error && !isMissingTableError(error)) throw new Error(`No se pudo borrar lo elegido en los empates de zona (${error.code || "sin código"}).`)
}

/** Para el panel: si falta la migración 033. */
export async function isTieMigrationMissing(): Promise<boolean> {
  const { error } = await createPublicClient().from(TABLE).select("id").limit(1)
  return isMissingTableError(error)
}
