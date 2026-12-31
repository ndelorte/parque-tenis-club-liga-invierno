import { usesRules2027 } from "@/lib/circuito/season"
import type { ZoneRules } from "@/lib/circuito/zoneTable"
import { readCategoryTieChoices } from "@/lib/data/circuito/zoneTies"
import { buildMasterZone, type MasterZone } from "@/lib/mid-master/masterZones"
import {
  knockoutUpdates,
  lostKnockoutResults,
  semifinalSlots,
  type KnockoutRow,
  type KnockoutUpdate,
} from "@/lib/mid-master/semifinalSlots"
import { createAdminClient } from "@/lib/supabase/admin"
import { normalizeGroupName } from "./index"
import type { DbMmGroup, DbMmMatch, DbMmParticipant } from "./types"

// Lo que hace falta para cambiar una zona de un Master de 2027 desde el panel (S5):
// quiénes pasan, si hay un empate para el organizador y qué semifinales cambian. Lee con
// el cliente admin y un error se lanza: no se decide nada con datos a medias.

export interface MasterBracket {
  categoryId: string
  rules: ZoneRules
  groups: { A: DbMmGroup; B: DbMmGroup }
  participants: DbMmParticipant[]
  matches: DbMmMatch[]
}

const READ_ERROR = "No se pudieron leer las zonas del torneo. No se cambió nada: probá de nuevo."

/** El cuadro de una categoría, o null si su Master es de 2026 o anterior (sigue como estaba). */
export async function loadMasterBracket(categoryId: string): Promise<MasterBracket | null> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- tablas mid_master_*, sin tipado estricto
  const db = createAdminClient() as any
  const category = await db.from("mid_master_categories").select("edition_id").eq("id", categoryId).maybeSingle()
  if (category.error) throw new Error(READ_ERROR)
  if (!category.data) return null
  const edition = await db.from("mid_master_editions").select("year").eq("id", category.data.edition_id).maybeSingle()
  if (edition.error) throw new Error(READ_ERROR)
  if (!edition.data || !usesRules2027(edition.data.year)) return null

  const [groups, participants, matches, tieChoices] = await Promise.all([
    db.from("mid_master_groups").select("*").eq("category_id", categoryId),
    db.from("mid_master_participants").select("*").eq("category_id", categoryId),
    db
      .from("mid_master_matches")
      .select("*")
      .eq("category_id", categoryId)
      .order("match_order", { ascending: true })
      .order("created_at", { ascending: true }),
    readCategoryTieChoices("master_category_id", categoryId, db),
  ])
  if (groups.error || participants.error || matches.error) throw new Error(READ_ERROR)
  const group = (name: "Zona A" | "Zona B") => (groups.data as DbMmGroup[]).find((g) => normalizeGroupName(g.name) === name)
  const [A, B] = [group("Zona A"), group("Zona B")]
  if (!A || !B) throw new Error("La categoría no tiene las zonas A y B.")
  return {
    categoryId,
    rules: { year: edition.data.year, tieChoices },
    groups: { A, B },
    participants: participants.data as DbMmParticipant[],
    matches: matches.data as DbMmMatch[],
  }
}

export function bracketZones({ groups, participants, matches, rules }: MasterBracket): { A: MasterZone; B: MasterZone } {
  const zone = (group: DbMmGroup) =>
    buildMasterZone(
      participants.filter((p) => p.group_name?.trim().toUpperCase() === group.name.trim().toUpperCase()),
      matches.filter((m) => m.group_id === group.id),
      rules,
    )
  return { A: zone(groups.A), B: zone(groups.B) }
}

const knockoutOf = ({ matches }: MasterBracket): { semifinals: KnockoutRow[]; final: KnockoutRow | null } => ({
  semifinals: matches.filter((m) => m.group_id === null && m.phase === "semifinal"),
  final: matches.find((m) => m.group_id === null && m.phase === "final") ?? null,
})

/** Qué cambia en semifinales y final al pasar de un estado a otro, y qué resultados se pierden. */
export function planKnockout(
  before: MasterBracket,
  after: MasterBracket,
  { fillEmpty }: { fillEmpty: boolean },
): { updates: KnockoutUpdate[]; lostResults: string[] } {
  const { semifinals, final } = knockoutOf(before)
  const slots = (bracket: MasterBracket) => {
    const zones = bracketZones(bracket)
    return semifinalSlots(zones.A.firstTwo, zones.B.firstTwo)
  }
  const updates = knockoutUpdates(semifinals, final, slots(before), slots(after), { fillEmpty })
  const nameOf = (id: string) => before.participants.find((p) => p.id === id)?.name ?? "?"
  return { updates, lostResults: lostKnockoutResults(updates, semifinals, final, nameOf) }
}

/** Por qué una zona todavía no dice quiénes pasan, o null si ya los dice. */
export function zoneBlocker(name: "A" | "B", zone: MasterZone, matches: DbMmMatch[]): string | null {
  if (zone.firstTwo[0] && zone.firstTwo[1]) return null
  if (matches.some((m) => !m.winner_participant_id)) return `Faltan partidos de la Zona ${name}: todavía no se sabe quiénes pasan.`
  if (zone.tie) return `Hay un empate en la Zona ${name}: elegí primero quién pasa.`
  return `No se puede saber quiénes pasan de la Zona ${name}: revisá los marcadores.`
}
