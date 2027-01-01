import { createPublicClient } from "@/lib/supabase/public"
import { usesRules2027 } from "@/lib/circuito/season"
import type { ZoneRules, ZoneTieChoice } from "@/lib/circuito/zoneTable"
import { readCategoryTieChoices, readTieChoices } from "@/lib/data/circuito/zoneTies"
import { getProfileDirectory } from "@/lib/data/players/directory"
import { buildMasterZone, pendingTie } from "@/lib/mid-master/masterZones"
import { withProfiles } from "@/lib/players/profiles/links"
import type {
  DbMmCategory,
  DbMmEdition,
  DbMmGroup,
  DbMmMatch,
  DbMmParticipant,
  MmCategoryAdminData,
} from "./types"
import { getZoneSize, getDisplayOrder, normalizeType } from "./types"
import type {
  MmCategory,
  MmKnockout,
  MmKnockoutMatch,
  MmMatch,
  MmParticipant,
  MmZone,
  MatchStatus,
} from "@/lib/mid-master/types"

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyRow = Record<string, any>

// Cast helper: permite queries a tablas mid_master_* fuera del tipo Database
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function supabase(): Promise<any> {
  return createPublicClient()
}

function logError(fn: string, error: unknown) {
  console.error(`[mid-master] ${fn}:`, JSON.stringify(error))
}

// strict: una falla se lanza en vez de seguir sin esos datos, para lo que no puede salir
// incompleto sin aviso (la imagen del cronograma del día).
function noRows(fn: string, error: unknown, strict: boolean): never[] {
  logError(fn, error)
  if (strict) throw new Error("No se pudieron leer los partidos del torneo.")
  return []
}

// ── Schema helpers ────────────────────────────────────────────────────────────

function getParticipantName(row: AnyRow): string {
  return row.name ?? "—"
}

function getMatchStatus(row: AnyRow): string {
  return row.status ?? "pending"
}

// ── Editions ──────────────────────────────────────────────────────────────────

export async function getMmEditions(): Promise<DbMmEdition[]> {
  const sb = await supabase()
  const { data, error } = await sb.from("mid_master_editions").select("*")
  if (error) { logError("getMmEditions", error); return [] }
  return ((data as DbMmEdition[]) ?? []).sort((a, b) => b.year - a.year)
}

export async function getMmEditionBySlug(slug: string): Promise<DbMmEdition | null> {
  const sb = await supabase()
  const { data, error } = await sb.from("mid_master_editions").select("*").eq("slug", slug).maybeSingle()
  if (error) { logError("getMmEditionBySlug", error); return null }
  return (data as DbMmEdition) ?? null
}

// Ediciones "activas" (en curso) — hoy solo puede haber una a la vez, mismo
// criterio que getActiveTournament() de Liga. Excluye el Final Master
// (slug final-master-YYYY): tiene su propia sección.
export async function getMmActiveEdition(): Promise<DbMmEdition | null> {
  const sb = await supabase()
  const { data, error } = await sb
    .from("mid_master_editions")
    .select("*")
    .eq("status", "active")
    .not("slug", "like", "final-master-%")
    .order("year", { ascending: false })
    .limit(1)
    .maybeSingle()
  if (error) { logError("getMmActiveEdition", error); return null }
  return (data as DbMmEdition) ?? null
}

// ── Raw DB queries ────────────────────────────────────────────────────────────

export async function getMmCategories(editionId: string, strict = false): Promise<DbMmCategory[]> {
  const sb = await supabase()
  const { data, error } = await sb.from("mid_master_categories").select("*").eq("edition_id", editionId)
  if (error) return noRows("getMmCategories", error, strict)
  if (!data?.length) return []
  return (data as DbMmCategory[]).sort((a, b) => {
    const ao = getDisplayOrder(a), bo = getDisplayOrder(b)
    if (ao !== bo) return ao - bo
    return a.name.localeCompare(b.name)
  })
}

export async function getMmCategoryBySlug(editionId: string, slug: string): Promise<DbMmCategory | null> {
  const sb = await supabase()
  const { data, error } = await sb
    .from("mid_master_categories")
    .select("*")
    .eq("edition_id", editionId)
    .eq("slug", slug)
    .maybeSingle()
  if (error) { logError("getMmCategoryBySlug", error); return null }
  return (data as DbMmCategory) ?? null
}

export async function getMmGroupsByCategory(categoryId: string, strict = false): Promise<DbMmGroup[]> {
  const sb = await supabase()
  const { data, error } = await sb.from("mid_master_groups").select("*").eq("category_id", categoryId)
  if (error) return noRows("getMmGroupsByCategory", error, strict)
  return ((data as DbMmGroup[]) ?? []).sort((a, b) =>
    ((a.display_order ?? 999) - (b.display_order ?? 999)) || a.name.localeCompare(b.name)
  )
}

export async function getMmParticipantsByCategory(categoryId: string, strict = false): Promise<DbMmParticipant[]> {
  const sb = await supabase()
  const { data, error } = await sb
    .from("mid_master_participants")
    .select("*")
    .eq("category_id", categoryId)
    .order("display_order", { ascending: true })
  if (error) return noRows("getMmParticipantsByCategory", error, strict)
  return (data as DbMmParticipant[]) ?? []
}

export async function getMmMatchesByCategory(categoryId: string, strict = false): Promise<AnyRow[]> {
  const sb = await supabase()
  const { data, error } = await sb
    .from("mid_master_matches")
    .select("*")
    .eq("category_id", categoryId)
    .order("match_order", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: true })
  if (error) return noRows("getMmMatchesByCategory", error, strict)
  return data ?? []
}

// ── Adapters: DB → public component types ────────────────────────────────────

function adaptParticipant(p: AnyRow): MmParticipant {
  return { id: p.id, displayName: getParticipantName(p), seed: p.seed ?? undefined, ...(p.profiles && { profiles: p.profiles }) }
}

function adaptMatch(m: AnyRow): MmMatch {
  return {
    id: m.id,
    participantAId: m.participant_1_id ?? "",
    participantBId: m.participant_2_id ?? "",
    status: getMatchStatus(m) as MatchStatus,
    scheduledDate: m.scheduled_date ?? undefined,
    scheduledTime: m.scheduled_time ? m.scheduled_time.slice(0, 5) : undefined,
    venueId: m.venue_id ?? undefined,
    score: m.score ?? undefined,
    winnerId: m.winner_participant_id ?? undefined,
    isWalkover: m.is_walkover === true,
  }
}

export function normalizeGroupName(raw: string): "Zona A" | "Zona B" {
  const upper = raw.toUpperCase().trim()
  if (upper === "A" || upper.endsWith(" A") || upper.startsWith("A")) return "Zona A"
  return "Zona B"
}

function isGroupA(group: DbMmGroup): boolean {
  const upper = group.name.toUpperCase().trim()
  return upper === "A" || upper.endsWith(" A") || upper.startsWith("A") ||
    (group.display_order ?? 999) < 2
}

function adaptGroup(
  group: DbMmGroup,
  participants: AnyRow[],
  groupMatches: AnyRow[],
  rules: ZoneRules,
): MmZone {
  const zone = buildMasterZone(participants as DbMmParticipant[], groupMatches as DbMmMatch[], rules)
  return {
    id: group.id,
    name: normalizeGroupName(group.name),
    participants: participants.map(adaptParticipant),
    matches: groupMatches.map(adaptMatch),
    standings: zone.standings,
    pendingTie: pendingTie(zone) ?? undefined,
    pendingScore: zone.pendingScore?.ids,
  }
}

function adaptKnockout(knockoutMatches: AnyRow[], allParticipants: AnyRow[]): MmKnockout {
  const semis = knockoutMatches
    .filter((m) => m.phase === "semifinal")
    .sort(
      (a, b) =>
        (a.match_order ?? 999) - (b.match_order ?? 999) ||
        String(a.created_at ?? "").localeCompare(String(b.created_at ?? "")),
    )
  const finals = knockoutMatches.filter((m) => m.phase === "final")

  function adaptKM(m: AnyRow): MmKnockoutMatch {
    const aId = m.participant_1_id ?? undefined
    const bId = m.participant_2_id ?? undefined
    const pA = aId ? getParticipantName(allParticipants.find((p) => p.id === aId) ?? {}) : undefined
    const pB = bId ? getParticipantName(allParticipants.find((p) => p.id === bId) ?? {}) : undefined
    const phase = (m.phase ?? "semifinal") as "semifinal" | "final"
    return {
      id: m.id,
      phase,
      label: phase === "final" ? "Final" : "Semifinal",
      participantAId: aId,
      participantBId: bId,
      participantALabel: (pA && pA !== "—" ? pA : null) ?? "Por definir",
      participantBLabel: (pB && pB !== "—" ? pB : null) ?? "Por definir",
      status: getMatchStatus(m) as MatchStatus,
      scheduledDate: m.scheduled_date ?? undefined,
      scheduledTime: m.scheduled_time ? m.scheduled_time.slice(0, 5) : undefined,
      venueId: m.venue_id ?? undefined,
      score: m.score ?? undefined,
      winnerId: m.winner_participant_id ?? undefined,
      isWalkover: m.is_walkover === true,
    }
  }

  function emptyKM(id: string, phase: "semifinal" | "final", labelA: string, labelB: string): MmKnockoutMatch {
    return { id, phase, label: phase === "final" ? "Final" : "Semifinal", participantALabel: labelA, participantBLabel: labelB, status: "pending" }
  }

  return {
    semifinal1: semis[0] ? adaptKM(semis[0]) : emptyKM("sf1", "semifinal", "1° Zona A", "2° Zona B"),
    semifinal2: semis[1] ? adaptKM(semis[1]) : emptyKM("sf2", "semifinal", "1° Zona B", "2° Zona A"),
    final: finals[0] ? adaptKM(finals[0]) : emptyKM("f", "final", "Ganador SF 1", "Ganador SF 2"),
  }
}

// ── Construcción de categoría (común a público y admin) ───────────────────────

async function buildCategory(cat: DbMmCategory, rules: ZoneRules, strict = false): Promise<MmCategory | null> {
  const [groups, participants, allMatches, directory] = await Promise.all([
    getMmGroupsByCategory(cat.id, strict),
    getMmParticipantsByCategory(cat.id, strict),
    getMmMatchesByCategory(cat.id, strict),
    getProfileDirectory(),
  ])
  const allParticipants = withProfiles(participants, directory, normalizeType(cat.type) === "doubles")

  const groupA = groups.find(isGroupA) ?? groups[0]
  const groupB = groups.find((g) => !isGroupA(g)) ?? groups[1]
  if (!groupA || !groupB) {
    console.warn(`[mid-master] Categoría ${cat.slug} sin 2 grupos`)
    return null
  }

  // Participants are linked by group_name string ("A" / "B"), not by group_id FK
  const participantsA = allParticipants.filter((p) => p.group_name?.toUpperCase().trim() === groupA.name.toUpperCase().trim())
  const participantsB = allParticipants.filter((p) => p.group_name?.toUpperCase().trim() === groupB.name.toUpperCase().trim())

  // Matches are linked by group_id FK
  const matchesA = allMatches.filter((m) => m.group_id === groupA.id)
  const matchesB = allMatches.filter((m) => m.group_id === groupB.id)
  const knockoutMatches = allMatches.filter((m) => !m.group_id)

  return {
    id: cat.id,
    slug: cat.slug,
    name: cat.name,
    shortName: cat.name,
    type: normalizeType(cat.type),
    zoneSize: getZoneSize(cat),
    zones: [
      adaptGroup(groupA, participantsA, matchesA, rules),
      adaptGroup(groupB, participantsB, matchesB, rules),
    ] as [MmZone, MmZone],
    knockout: adaptKnockout(knockoutMatches, allParticipants),
  }
}

// ── Public composite queries ──────────────────────────────────────────────────

type EditionYear = Pick<DbMmEdition, "id" | "year">

// Lo que eligió el organizador en los empates de zona, que existen desde 2027 (S5). Si no
// se puede leer, lanza: la página no puede decir "a definir" por una lectura fallida.
export async function getMmCategoriesForPublic({ id, year }: EditionYear, { strict = false } = {}): Promise<MmCategory[]> {
  const categories = await getMmCategories(id, strict)
  if (!categories.length) return []
  const tieChoicesOf: (categoryId: string) => ZoneTieChoice[] = usesRules2027(year)
    ? await readTieChoices("master_category_id", categories.map((c) => c.id))
    : () => []
  const results = await Promise.all(categories.map((c) => buildCategory(c, { year, tieChoices: tieChoicesOf(c.id) }, strict)))
  // Sin participantes en zonas (ej. una categoría del Final Master sin
  // inscriptos) no se muestra.
  return results.filter(
    (r): r is MmCategory => r !== null && r.zones[0].participants.length + r.zones[1].participants.length > 0,
  )
}

export async function getMmCategoryForPublic({ id, year }: EditionYear, slug: string): Promise<MmCategory | null> {
  const cat = await getMmCategoryBySlug(id, slug)
  if (!cat) return null
  const tieChoices = usesRules2027(year) ? await readCategoryTieChoices("master_category_id", cat.id) : []
  return buildCategory(cat, { year, tieChoices })
}

// ── Admin composite query ─────────────────────────────────────────────────────

export async function getMmCategoryAdminData({ id, year }: EditionYear, slug: string): Promise<MmCategoryAdminData | null> {
  const cat = await getMmCategoryBySlug(id, slug)
  if (!cat) return null

  const [groups, allParticipants, matches, tieChoices] = await Promise.all([
    getMmGroupsByCategory(cat.id),
    getMmParticipantsByCategory(cat.id),
    getMmMatchesByCategory(cat.id),
    usesRules2027(year) ? readCategoryTieChoices("master_category_id", cat.id).catch(() => null) : [],
  ])

  const groupA = groups.find(isGroupA) ?? groups[0]
  const groupB = groups.find((g) => !isGroupA(g)) ?? groups[1]
  if (!groupA || !groupB) return null

  const participantsA = allParticipants.filter((p) => p.group_name?.toUpperCase().trim() === groupA.name.toUpperCase().trim())
  const participantsB = allParticipants.filter((p) => p.group_name?.toUpperCase().trim() === groupB.name.toUpperCase().trim())

  const matchesA = matches.filter((m: AnyRow) => m.group_id === groupA.id) as DbMmMatch[]
  const matchesB = matches.filter((m: AnyRow) => m.group_id === groupB.id) as DbMmMatch[]

  return {
    category: cat,
    groupA: { group: groupA, participants: participantsA, matches: matchesA },
    groupB: { group: groupB, participants: participantsB, matches: matchesB },
    zones: tieChoices && {
      A: buildMasterZone(participantsA, matchesA, { year, tieChoices }),
      B: buildMasterZone(participantsB, matchesB, { year, tieChoices }),
    },
    knockoutMatches: matches.filter((m: AnyRow) => !m.group_id) as DbMmMatch[],
    allParticipants,
  }
}
