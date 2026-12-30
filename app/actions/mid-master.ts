"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { isRequestFromAdmin } from "@/lib/auth/requireAdmin"
import { redirect } from "next/navigation"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import { parseMmScore, determineWinner } from "@/lib/mid-master/parseMmScore"
import { isPlayedMatch } from "@/lib/final-master/draw"
import { MASTER_KINDS, panelMasterKind, type MasterKind } from "@/lib/final-master/kinds"
import { MIGRATION_025_MESSAGE } from "@/lib/mid-master/migration025"
import { masterZoneTies, pendingTie } from "@/lib/mid-master/masterZones"
import type { KnockoutUpdate } from "@/lib/mid-master/semifinalSlots"
import { tieChoiceSchema } from "@/lib/circuito/zoneTieSchema"
import { checkTieChoice, withTieChoice } from "@/lib/circuito/zoneTies"
import type { ZoneTieChoice } from "@/lib/circuito/zoneTable"
import { saveTieChoice } from "@/lib/data/circuito/zoneTies"
import { bracketZones, loadMasterBracket, planKnockout, zoneBlocker, type MasterBracket } from "@/lib/data/mid-master/zoneChanges"
import type { DbMmMatch } from "@/lib/data/mid-master/types"
import { isMissingColumnError } from "@/lib/playoffs/migration021"

type ActionResult = { ok: true } | { ok: false; error: string }
// lostResults: el cambio borraría resultados de semifinal o final; el panel pregunta antes.
type ZoneActionResult = { ok: true } | { ok: false; error: string; lostResults?: string[] }

const UNAUTHORIZED: { ok: false; error: string } = { ok: false, error: "No autorizado." }

type KoRow = {
  id: string
  phase: string
  status: string | null
  score: string | null
  winner_participant_id: string | null
  participant_1_id: string | null
  participant_2_id: string | null
}

// Helper: Supabase sin tipado estricto para tablas mid_master_*
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function db() { return createAdminClient() as any }

// Sirve para cualquier edición (Mid Master y Final Master).
function revalidateMm() {
  revalidatePath("/panel-circuito", "layout")
  revalidatePath("/circuito-del-parque", "layout")
}

// Una edición finalizada (Mid Master o Final Master) sigue permitiendo cargar y
// corregir resultados y fechas, pero no cambiar participantes ni cuadros.
// Devuelve el mensaje de error, o null si se puede (ediciones active o upcoming).
// Si no se puede leer, falla cerrado.
const finishedEditionMessage = (kind: MasterKind) =>
  `El ${MASTER_KINDS[kind].name} está finalizado: no se pueden cambiar participantes ni cuadros. Si hace falta, reabrilo primero.`

async function finishedEditionError(table: "mid_master_matches" | "mid_master_participants" | "mid_master_categories", id: string): Promise<string | null> {
  const readError = "No se pudo verificar el estado de la edición; probá de nuevo."
  let categoryId = id
  if (table !== "mid_master_categories") {
    const { data: row, error } = await db().from(table).select("category_id").eq("id", id).maybeSingle()
    if (error) return readError
    if (!row) return null // el llamador informa que no existe
    categoryId = row.category_id
  }
  const { data: category, error: catError } = await db().from("mid_master_categories").select("edition_id").eq("id", categoryId).maybeSingle()
  if (catError) return readError
  if (!category) return null
  const { data: edition, error: edError } = await db().from("mid_master_editions").select("status, slug, year").eq("id", category.edition_id).maybeSingle()
  if (edError) return readError
  // Solo los que se pueden reabrir desde el panel: el Final Master y, desde 2027, el Mid
  // Master. El de 2026 finalizado sigue pudiendo corregir participantes y cruces.
  const kind = edition && panelMasterKind(edition)
  return kind && edition.status === "finished" ? finishedEditionMessage(kind) : null
}

// Guarda el resultado con la marca de WO. Sin la migración 025 un resultado
// normal se guarda igual, sin la columna; un WO no se puede guardar.
async function writeResult(matchId: string, values: Record<string, unknown>, isWalkover: boolean) {
  const write = (v: Record<string, unknown>) => db().from("mid_master_matches").update(v).eq("id", matchId)
  const { error } = await write({ ...values, is_walkover: isWalkover })
  if (!isMissingColumnError(error)) return error
  if (isWalkover) return { message: MIGRATION_025_MESSAGE, missingMigration: true }
  return (await write(values)).error
}

// Lo que manda el panel: los ids son textos y el resto tiene su validación propia.
const idSchema = z.string().min(1).max(64)
const resultSchema = z.object({
  matchId: idSchema,
  score: z.string().max(60),
  isFinal: z.boolean(),
  walkoverWinnerId: z.string().max(64).nullable(),
})
const INVALID_INPUT: { ok: false; error: string } = { ok: false, error: "Datos inválidos; recargá la página y probá de nuevo." }

const message = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback)

// ── Zonas desde 2027 (S5) ─────────────────────────────────────

// Qué semifinales cambian si la zona queda como en `after`. Devuelve los cambios, o el
// aviso si se perderían resultados y el organizador todavía no lo confirmó.
function planZoneChange(
  before: MasterBracket,
  after: MasterBracket,
  options: { fillEmpty: boolean; confirmedLoss: boolean },
): { updates: KnockoutUpdate[]; blocked?: never } | { blocked: ZoneActionResult } {
  const { updates, lostResults } = planKnockout(before, after, options)
  if (lostResults.length > 0 && !options.confirmedLoss) {
    return { blocked: { ok: false, error: "Con este cambio se borran resultados ya cargados.", lostResults } }
  }
  return { updates }
}

async function writeKnockout(updates: readonly KnockoutUpdate[]): Promise<boolean> {
  for (const { id, participant_1_id, participant_2_id, clearResult } of updates) {
    const slots = { participant_1_id, participant_2_id }
    const error = clearResult
      ? await writeResult(id, { ...slots, score: null, winner_participant_id: null, status: "pending" }, false)
      : (await db().from("mid_master_matches").update(slots).eq("id", id)).error
    if (error) return false
  }
  return true
}

const KNOCKOUT_WRITE_ERROR = "El cambio se guardó, pero no se pudieron actualizar las semifinales. Revisalas en el cuadro final."

// Guarda un partido de zona de un Master de 2027 y corrige las semifinales ya asignadas.
// null: no es de 2027 o no es de zona, sigue el camino de siempre.
async function planZoneMatch(
  match: DbMmMatch,
  values: Pick<DbMmMatch, "winner_participant_id" | "score" | "is_walkover">,
  confirmedLoss: boolean,
): Promise<ReturnType<typeof planZoneChange> | null> {
  if (match.group_id === null) return null
  const before = await loadMasterBracket(match.category_id)
  if (!before) return null
  const after = { ...before, matches: before.matches.map((m) => (m.id === match.id ? { ...m, ...values, status: "played" } : m)) }
  return planZoneChange(before, after, { fillEmpty: false, confirmedLoss })
}

/** Quién pasa en un empate de tres o más de una zona del Master (desde 2027). */
export async function resolveMasterZoneTieAction(
  categoryId: string,
  choice: ZoneTieChoice,
  confirmedLoss = false,
): Promise<ZoneActionResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  const parsed = tieChoiceSchema.safeParse({ categoryId, ...choice })
  if (!parsed.success) return { ok: false, error: "La elección no es válida. Actualizá la página y probá de nuevo." }
  const { categoryId: id, ...picked } = parsed.data
  try {
    const before = await loadMasterBracket(id)
    if (!before) return { ok: false, error: "Los empates de zona se eligen en los Master desde 2027." }
    const { A, B } = bracketZones(before)
    const checked = checkTieChoice(masterZoneTies(A, B), picked)
    if (checked.error !== undefined) return { ok: false, error: checked.error }
    const after = { ...before, rules: { ...before.rules, tieChoices: withTieChoice(before.rules.tieChoices, picked) } }
    const plan = planZoneChange(before, after, { fillEmpty: true, confirmedLoss: confirmedLoss === true })
    if (plan.blocked) return plan.blocked
    await saveTieChoice("master_category_id", id, checked.zone, picked)
    const written = await writeKnockout(plan.updates)
    revalidateMm()
    return written ? { ok: true } : { ok: false, error: KNOCKOUT_WRITE_ERROR }
  } catch (e) {
    return { ok: false, error: message(e, "No se pudo guardar quién pasa. Probá de nuevo.") }
  }
}

// ── Auth ──────────────────────────────────────────────────────

export async function signOutMaster() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect("/panel-circuito/login")
}

// ── Match: schedule ───────────────────────────────────────────

export async function updateMmMatchSchedule(
  matchId: string,
  scheduledDate: string,
  scheduledTime: string,
): Promise<ActionResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  const { data: current, error: readError } = await db()
    .from("mid_master_matches")
    .select("status, winner_participant_id, score")
    .eq("id", matchId)
    .maybeSingle()
  if (readError) return { ok: false, error: "No se pudo leer el partido; probá de nuevo." }
  if (!current) return { ok: false, error: "No se encontró el partido." }
  // Un partido jugado (o por walkover) conserva su estado: solo cambia la fecha/hora.
  const keepsStatus = isPlayedMatch(current)
  const update: Record<string, unknown> = {
    scheduled_date: scheduledDate || null,
    scheduled_time: scheduledTime || null,
  }
  if (!keepsStatus) update.status = scheduledDate ? "scheduled" : "pending"
  const { error } = await db().from("mid_master_matches").update(update).eq("id", matchId)

  if (error) return { ok: false, error: "Error al guardar la fecha." }
  revalidateMm()
  return { ok: true }
}

// ── Match: result ─────────────────────────────────────────────

export async function updateMmMatchResult(
  matchId: string,
  score: string,
  isFinal: boolean,
  // Con valor (aunque sea ""), es un WO: el ganador lo fija el marcador.
  walkoverWinnerId: string | null = null,
  confirmedLoss = false,
): Promise<ZoneActionResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  if (!resultSchema.safeParse({ matchId, score, isFinal, walkoverWinnerId }).success) return INVALID_INPUT
  const isWalkover = walkoverWinnerId !== null
  if (isWalkover && !walkoverWinnerId) return { ok: false, error: "Elegí quién ganó por WO." }

  let setsA = 0, setsB = 0
  if (!isWalkover) {
    try {
      const parsed = parseMmScore(score, isFinal)
      setsA = parsed.setsA; setsB = parsed.setsB
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : "Score inválido." }
    }
  }

  const { data: match, error: fetchError } = await db()
    .from("mid_master_matches")
    .select("*")
    .eq("id", matchId)
    .maybeSingle()

  if (fetchError || !match) return { ok: false, error: "Partido no encontrado." }
  if (!match.participant_1_id || !match.participant_2_id) {
    return { ok: false, error: "El partido no tiene participantes asignados." }
  }

  let winnerId: string
  if (walkoverWinnerId !== null) {
    if (walkoverWinnerId !== match.participant_1_id && walkoverWinnerId !== match.participant_2_id) {
      return { ok: false, error: "El ganador por WO no juega este partido." }
    }
    winnerId = walkoverWinnerId
    // El marcador va participante 1 - participante 2.
    score = winnerId === match.participant_1_id ? "6-0 6-0" : "0-6 0-6"
  } else {
    try {
      winnerId = determineWinner(setsA, setsB, match.participant_1_id, match.participant_2_id)
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : "Error al determinar ganador." }
    }
  }

  // Desde 2027, un resultado de zona corrige las semifinales ya asignadas.
  let zonePlan: Awaited<ReturnType<typeof planZoneMatch>>
  try {
    zonePlan = await planZoneMatch(match, { score, winner_participant_id: winnerId, is_walkover: isWalkover }, confirmedLoss === true)
  } catch (e) {
    return { ok: false, error: message(e, "No se pudo leer la zona; probá de nuevo.") }
  }
  if (zonePlan?.blocked) return zonePlan.blocked

  // En semifinales, la final sigue al ganador. Se lee antes de escribir para
  // no dejar el cuadro a medias.
  const winnerChanged = match.winner_participant_id !== winnerId
  let finalMatch: KoRow | null = null
  let finalists: [string, string] | null = null
  if (match.phase === "semifinal") {
    const { data: koMatches, error: koError } = await db()
      .from("mid_master_matches")
      .select("id, phase, status, score, winner_participant_id, participant_1_id, participant_2_id")
      .eq("category_id", match.category_id)
      .is("group_id", null)
      .order("match_order", { ascending: true })
      .order("created_at", { ascending: true })
    if (koError || !koMatches) return { ok: false, error: "No se pudo leer el cuadro final; probá de nuevo." }

    const semis = (koMatches as KoRow[]).filter((m) => m.phase === "semifinal")
    finalMatch = (koMatches as KoRow[]).find((m) => m.phase === "final") ?? null
    const winners = semis.map((m) => (m.id === matchId ? winnerId : m.winner_participant_id))
    if (semis.length === 2 && winners[0] && winners[1]) finalists = [winners[0], winners[1]]

    // Con la final jugada, cambiar quién ganó la semifinal dejaría en la final
    // a alguien que no llegó: primero hay que borrar el resultado de la final.
    if (finalMatch && isPlayedMatch(finalMatch) && winnerChanged) {
      const inFinal = [finalMatch.participant_1_id, finalMatch.participant_2_id]
      if (!inFinal.includes(winnerId)) {
        return {
          ok: false,
          error: "La final ya está jugada con otro finalista. Borrá primero el resultado de la final y después corregí la semifinal.",
        }
      }
    }
  }

  // Un WO queda "played": las posiciones no cambian; la marca es is_walkover.
  const error = await writeResult(matchId, { score, winner_participant_id: winnerId, status: "played" }, isWalkover)

  if (error) {
    if ("missingMigration" in error) return { ok: false, error: error.message }
    return { ok: false, error: `Error al guardar el resultado: ${error.message}` }
  }

  if (zonePlan?.updates && !(await writeKnockout(zonePlan.updates))) {
    revalidateMm()
    return { ok: false, error: KNOCKOUT_WRITE_ERROR }
  }

  // Los finalistas se escriben solo si cambió el ganador de la semifinal o si a
  // la final le falta alguien: marcar WO o corregir el marcador con el mismo
  // ganador no pisa una final armada a mano. Una final jugada no se toca, y si
  // ya tiene a los dos finalistas no se reordenan (el marcador está orientado
  // participante 1 - participante 2).
  if (finalMatch && finalists && !isPlayedMatch(finalMatch)) {
    const current = [finalMatch.participant_1_id, finalMatch.participant_2_id]
    const incomplete = !current[0] || !current[1]
    const alreadySet = current.includes(finalists[0]) && current.includes(finalists[1])
    if ((winnerChanged || incomplete) && !alreadySet) {
      const { error: finalError } = await db()
        .from("mid_master_matches")
        .update({ participant_1_id: finalists[0], participant_2_id: finalists[1] })
        .eq("id", finalMatch.id)
      if (finalError) {
        return { ok: false, error: "El resultado se guardó, pero no se pudieron actualizar los finalistas. Asignalos a mano en la final." }
      }
    }
  }

  revalidateMm()
  return { ok: true }
}

// ── Match: clear result ───────────────────────────────────────

export async function clearMmMatchResult(matchId: string, confirmedLoss = false): Promise<ZoneActionResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  if (!idSchema.safeParse(matchId).success) return INVALID_INPUT
  const { data: match, error: readError } = await db().from("mid_master_matches").select("*").eq("id", matchId).maybeSingle()
  if (readError || !match) return { ok: false, error: "No se pudo leer el partido; probá de nuevo." }
  const cleared = { score: null, winner_participant_id: null }
  let zonePlan: Awaited<ReturnType<typeof planZoneMatch>>
  try {
    zonePlan = await planZoneMatch(match, { ...cleared, is_walkover: false }, confirmedLoss === true)
  } catch (e) {
    return { ok: false, error: message(e, "No se pudo leer la zona; probá de nuevo.") }
  }
  if (zonePlan?.blocked) return zonePlan.blocked
  const error = await writeResult(matchId, { ...cleared, status: "pending" }, false)

  if (error) return { ok: false, error: "Error al borrar el resultado." }
  const written = !zonePlan?.updates || (await writeKnockout(zonePlan.updates))
  revalidateMm()
  return written ? { ok: true } : { ok: false, error: KNOCKOUT_WRITE_ERROR }
}

// ── Participant: add new ──────────────────────────────────────

export async function addMmParticipant(
  categoryId: string,
  groupId: string,
  groupName: string,
  displayName: string,
): Promise<ActionResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  const name = displayName.trim()
  if (!name) return { ok: false, error: "El nombre no puede estar vacío." }
  const locked = await finishedEditionError("mid_master_categories", categoryId)
  if (locked) return { ok: false, error: locked }

  const supabase = db()

  const { data: existing, error: fetchError } = await supabase
    .from("mid_master_participants")
    .select("id")
    .eq("category_id", categoryId)
    .eq("group_name", groupName)

  if (fetchError) return { ok: false, error: "Error al obtener participantes." }

  const displayOrder = (existing?.length ?? 0) + 1

  const accentMap: Record<string, string> = {
    a: 'a', e: 'e', i: 'i', o: 'o', u: 'u', n: 'n',
    A: 'a', E: 'e', I: 'i', O: 'o', U: 'u', N: 'n',
  }
  const slug = Array.from(name)
    .map((c) => accentMap[c.normalize('NFD')[0]] ?? c)
    .join('')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    + '-' + Date.now()

  const { data: newP, error: insertError } = await supabase
    .from("mid_master_participants")
    .insert({ category_id: categoryId, name, slug, group_name: groupName, display_order: displayOrder })
    .select("id")
    .single()

  if (insertError || !newP) return { ok: false, error: `Error al agregar la jugadora: ${insertError?.message ?? "sin datos"}` }

  if (existing?.length > 0) {
    const matchInserts = (existing as { id: string }[]).map((p) => ({
      category_id: categoryId,
      group_id: groupId,
      phase: "group",
      participant_1_id: p.id,
      participant_2_id: newP.id,
      status: "pending",
    }))

    const { error: matchError } = await supabase.from("mid_master_matches").insert(matchInserts)
    if (matchError) return { ok: false, error: `Error al crear partidos: ${matchError.message}` }
  }

  revalidateMm()
  return { ok: true }
}

// ── Participant: update name ──────────────────────────────────

export async function updateMmParticipant(
  participantId: string,
  displayName: string,
): Promise<ActionResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  const name = displayName.trim()
  if (!name) return { ok: false, error: "El nombre no puede estar vacío." }
  const locked = await finishedEditionError("mid_master_participants", participantId)
  if (locked) return { ok: false, error: locked }

  const { error } = await db()
    .from("mid_master_participants")
    .update({ name })
    .eq("id", participantId)

  if (error) return { ok: false, error: "Error al actualizar el nombre." }

  revalidateMm()
  return { ok: true }
}

// ── Knockout: asignar clasificados desde standings ────────────

export async function resolveKnockoutParticipants(
  categoryId: string,
): Promise<ActionResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  if (!idSchema.safeParse(categoryId).success) return INVALID_INPUT

  // Desde 2027 pasan los de buildMasterZone, con las zonas terminadas y sin empates por
  // definir. Se ocupan los lugares vacíos: lo ya asignado no se toca.
  try {
    const bracket = await loadMasterBracket(categoryId)
    if (bracket) return await assignSemifinalists(bracket)
  } catch (e) {
    return { ok: false, error: message(e, "Error al obtener datos.") }
  }
  const supabase = db()

  // Fetch groups
  const { data: groups } = await supabase
    .from("mid_master_groups")
    .select("id, name")
    .eq("category_id", categoryId)
    .order("name", { ascending: true })

  if (!groups || groups.length < 2) {
    return { ok: false, error: "No se encontraron las zonas." }
  }

  const groupA = groups.find((g: { name: string }) => g.name.toUpperCase().includes("A")) ?? groups[0]
  const groupB = groups.find((g: { name: string }) => g.name.toUpperCase().includes("B")) ?? groups[1]

  // Fetch matches and participants for standings
  const { data: matches } = await supabase
    .from("mid_master_matches")
    .select("*")
    .eq("category_id", categoryId)

  const { data: partsA } = await supabase
    .from("mid_master_participants")
    .select("*")
    .eq("category_id", categoryId)
    .eq("group_name", groupA.name)

  const { data: partsB } = await supabase
    .from("mid_master_participants")
    .select("*")
    .eq("category_id", categoryId)
    .eq("group_name", groupB.name)

  if (!matches || !partsA || !partsB) {
    return { ok: false, error: "Error al obtener datos." }
  }

  const { calculateZoneStandings } = await import("@/lib/mid-master/calculateZoneStandings")

  const standingsA = calculateZoneStandings(
    partsA,
    matches.filter((m: { group_id: string }) => m.group_id === groupA.id),
  )
  const standingsB = calculateZoneStandings(
    partsB,
    matches.filter((m: { group_id: string }) => m.group_id === groupB.id),
  )

  if (standingsA.length < 2 || standingsB.length < 2) {
    return { ok: false, error: "Faltan participantes en las zonas." }
  }

  const first_A = partsA.find((p: { id: string }) => p.id === standingsA[0].participantId)
  const second_A = partsA.find((p: { id: string }) => p.id === standingsA[1].participantId)
  const first_B = partsB.find((p: { id: string }) => p.id === standingsB[0].participantId)
  const second_B = partsB.find((p: { id: string }) => p.id === standingsB[1].participantId)

  if (!first_A || !second_A || !first_B || !second_B) {
    return { ok: false, error: "No hay clasificados suficientes." }
  }

  // Fetch knockout matches
  const { data: koMatches } = await supabase
    .from("mid_master_matches")
    .select("id, phase")
    .eq("category_id", categoryId)
    .is("group_id", null)
    .order("match_order", { ascending: true })
    .order("created_at", { ascending: true })

  if (!koMatches || koMatches.length < 2) {
    return { ok: false, error: "No se encontraron partidos de cuadro final." }
  }

  const sfMatches = koMatches.filter((m: { phase: string }) => m.phase === "semifinal")
  if (sfMatches.length < 2) {
    return { ok: false, error: "No hay suficientes partidos de semifinal." }
  }

  await Promise.all([
    supabase.from("mid_master_matches").update({
      participant_1_id: first_A.id,
      participant_2_id: second_B.id,
    }).eq("id", sfMatches[0].id),

    supabase.from("mid_master_matches").update({
      participant_1_id: first_B.id,
      participant_2_id: second_A.id,
    }).eq("id", sfMatches[1].id),
  ])

  revalidateMm()
  return { ok: true }
}

async function assignSemifinalists(bracket: MasterBracket): Promise<ActionResult> {
  const locked = await finishedEditionError("mid_master_categories", bracket.categoryId)
  if (locked) return { ok: false, error: locked }
  const zones = bracketZones(bracket)
  for (const name of ["A", "B"] as const) {
    const blocker = zoneBlocker(name, zones[name], bracket.matches.filter((m) => m.group_id === bracket.groups[name].id))
    if (blocker) return { ok: false, error: blocker }
  }
  if (bracket.matches.filter((m) => m.phase === "semifinal").length < 2) {
    return { ok: false, error: "No hay suficientes partidos de semifinal." }
  }
  const { updates } = planKnockout(bracket, bracket, { fillEmpty: true })
  const written = await writeKnockout(updates)
  revalidateMm()
  return written ? { ok: true } : { ok: false, error: "No se pudieron asignar los semifinalistas; probá de nuevo." }
}

// ── Knockout: asignar participantes manualmente ───────────────

export async function assignMmMatchParticipants(
  matchId: string,
  participant1Id: string,
  participant2Id: string,
): Promise<ActionResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  if (!participant1Id || !participant2Id) {
    return { ok: false, error: "Seleccioná los dos participantes." }
  }
  if (![matchId, participant1Id, participant2Id].every((id) => idSchema.safeParse(id).success)) return INVALID_INPUT
  if (participant1Id === participant2Id) {
    return { ok: false, error: "Los participantes deben ser distintos." }
  }
  const locked = await finishedEditionError("mid_master_matches", matchId)
  if (locked) return { ok: false, error: locked }
  const tieError = await undefinedTieError(matchId, [participant1Id, participant2Id])
  if (tieError) return { ok: false, error: tieError }
  const { error } = await db()
    .from("mid_master_matches")
    .update({ participant_1_id: participant1Id, participant_2_id: participant2Id })
    .eq("id", matchId)
  if (error) return { ok: false, error: "Error al asignar participantes." }
  revalidateMm()
  return { ok: true }
}

// Desde 2027 nadie de un empate a definir juega una semifinal hasta que el organizador
// elija quién pasa (S5).
async function undefinedTieError(matchId: string, ids: string[]): Promise<string | null> {
  const { data: match, error } = await db().from("mid_master_matches").select("category_id, phase").eq("id", matchId).maybeSingle()
  if (error) return "No se pudo leer el partido; probá de nuevo."
  if (match?.phase !== "semifinal") return null
  try {
    const bracket = await loadMasterBracket(match.category_id)
    if (!bracket) return null
    const zones = bracketZones(bracket)
    const name = (["A", "B"] as const).find((zone) => pendingTie(zones[zone])?.some((id) => ids.includes(id)))
    return name ? `Hay un empate en la Zona ${name}: elegí primero quién pasa.` : null
  } catch (e) {
    return message(e, "No se pudo leer la zona; probá de nuevo.")
  }
}

// ── Trigger revalidation (standings computed on-the-fly) ──────

export async function revalidateMmCategory(): Promise<void> {
  if (!(await isRequestFromAdmin())) return
  revalidateMm()
}
