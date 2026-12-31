import { createAdminClient } from "@/lib/supabase/admin"
import { generateBracket, selectDrawRule } from "@/lib/circuito/generateBracket"
import { CIRCUITO_FORMAT_SPEC } from "@/lib/circuito/formatSpec"
import { assertNoSchedules, readSchedule } from "@/lib/circuito/matchSchedule"
import { lostRepechajeSchedules, planRepechajeReshape, scheduledRepechaje, type ScheduledSlotMatch } from "@/lib/circuito/repechajeSchedule"
import { computeSlotUpdates, type BracketSlotMatch } from "@/lib/circuito/syncBracketSlots"
import type { CircuitoBracket, CircuitoParticipant, DrawFormatKind } from "@/lib/circuito/types"
import { assignSeedsFromRanking } from "@/lib/circuito/assignSeedsFromRanking"
import { canReorderBracket } from "@/lib/circuito/swapParticipants"
import { usesRules2027 } from "@/lib/circuito/season"
import { toConfirmIds } from "@/lib/circuito/toConfirm"
import type { SeedChoice } from "@/lib/circuito/drawSeeding"
import type { ZoneRules } from "@/lib/circuito/zoneTable"
import { prepareDrawSeeding } from "./drawSeeding"
import type { CircuitoMatchRow } from "./types"
import { getAnnualCircuitRanking } from "./ranking"
import { readCategoryTieChoices } from "./zoneTies"

type AdminClient = ReturnType<typeof createAdminClient>

export function toBracketSlotMatch(row: CircuitoMatchRow): BracketSlotMatch {
  return {
    id: row.id,
    bracket: row.bracket,
    round: row.round_number,
    position: row.position,
    zone: row.zone,
    participantAId: row.participant_a_id,
    participantBId: row.participant_b_id,
    winnerId: row.winner_id,
    score: row.score,
    isWalkover: row.is_walkover,
    isRetirement: row.is_retirement,
    thirdSetIsSuperTiebreak: row.third_set_is_super_tiebreak,
  }
}

const toScheduledMatch = (row: CircuitoMatchRow): ScheduledSlotMatch => ({ ...toBracketSlotMatch(row), ...readSchedule(row) })

/** Año de la edición y empates resueltos de una categoría por zonas. Una falla al leer se lanza. */
export async function readZoneRules(supabase: AdminClient, categoryId: string): Promise<ZoneRules> {
  const { data, error } = await supabase
    .from("circuito_categories")
    .select("circuito_editions!inner(year)")
    .eq("id", categoryId)
    .maybeSingle()
  if (error || !data) throw new Error("No se pudo leer el año del torneo. No se cambió el cuadro: probá de nuevo.")
  const { year } = (data as unknown as { circuito_editions: { year: number } }).circuito_editions
  return { year, tieChoices: usesRules2027(year) ? await readCategoryTieChoices("category_id", categoryId, supabase) : [] }
}

// Vuelca un CircuitoBracket (lib/circuito/generateBracket.ts) a filas de
// circuito_matches. Solo inserta: los lugares derivados (byes que avanzan,
// ganadores, clasificados de zona) los completa syncCircuitoBracketSlots.
export async function insertCircuitoBracket(
  supabase: AdminClient,
  categoryId: string,
  bracketType: "main" | "repechaje",
  bracket: CircuitoBracket,
): Promise<void> {
  const rows = bracket.rounds.flatMap((roundMatches, roundIdx) =>
    roundMatches.map((m, position) => ({
      category_id: categoryId,
      bracket: bracketType,
      round_number: roundIdx + 1,
      position,
      zone: m.group,
      participant_a_id: m.participantA?.id ?? null,
      participant_b_id: m.participantB?.id ?? null,
      status: "pending" as const,
    })),
  )

  const { error } = await supabase.from("circuito_matches").insert(rows)
  if (error) throw new Error(`Error al generar el cuadro: ${error.message}`)
}

// Deja armado el cuadro de repechaje (eliminación simple, 8+): forma fija,
// con todos los lugares vacíos — los va llenando syncCircuitoBracketSlots a
// medida que alguien pierde su primer partido (lib/circuito/repechajePlan.ts).
// Cuando ya se jugaron todos los primeros partidos, se achica al tamaño justo
// (cuadro entre los perdedores). Idempotente; devuelve true si escribió algo.
// Un repechaje ya en juego con otra forma (armado con el criterio anterior:
// solo perdedores de 1ª ronda) se deja como está.
// El día, la hora y la sede ya cargados siguen al mismo lugar contado desde la
// final (lib/circuito/repechajeSchedule.ts).
export async function ensureRepechajeStructure(supabase: AdminClient, categoryId: string): Promise<boolean> {
  const [{ data, error }, { data: participantRows, error: participantsError }] = await Promise.all([
    supabase.from("circuito_matches").select("*").eq("category_id", categoryId),
    supabase.from("circuito_participants").select("id, player_id, player_2_id, display_name").eq("category_id", categoryId),
  ])
  if (error) throw new Error(`Error al leer el cuadro: ${error.message}`)
  if (participantsError) throw new Error(`Error al leer participantes: ${participantsError.message}`)
  const rows = (data ?? []) as CircuitoMatchRow[]

  const plan = planRepechajeReshape(rows.map(toScheduledMatch), toConfirmIds(participantRows ?? []))
  if (!plan) return false

  const previous = rows.filter((r) => r.bracket === "repechaje")
  const hadRepechaje = previous.length > 0
  if (hadRepechaje) {
    const { error: deleteError } = await supabase
      .from("circuito_matches")
      .delete()
      .eq("category_id", categoryId)
      .eq("bracket", "repechaje")
    if (deleteError) throw new Error(`Error al rehacer el repechaje: ${deleteError.message}`)
  }

  // La columna de la sede es de la migración 034: solo se escribe si alguno la tiene cargada.
  const withVenue = plan.rows.some((r) => r.venueId)
  const empty = plan.rows.map((r) => ({
    category_id: categoryId,
    bracket: "repechaje" as const,
    round_number: r.round,
    position: r.position,
    zone: null,
    participant_a_id: null,
    participant_b_id: null,
    scheduled_date: r.date,
    scheduled_time: r.time,
    ...(withVenue && { venue_id: r.venueId }),
    status: r.date ? ("scheduled" as const) : ("pending" as const),
  }))
  if (empty.length === 0) return hadRepechaje
  const { error: insertError } = await supabase.from("circuito_matches").insert(empty)
  if (insertError) {
    const problem = `Error al armar el repechaje: ${insertError.message}.`
    if (!hadRepechaje) throw new Error(problem)
    // Sin transacciones: lo borrado se vuelve a poner como estaba, con lo ya programado.
    const { error: restoreError } = await supabase.from("circuito_matches").insert(previous)
    if (!restoreError) throw new Error(`${problem} El repechaje quedó como estaba.`)
    const lost = scheduledRepechaje(previous.map(toScheduledMatch))
    throw new Error(
      `${problem} El repechaje se borró: tocá «Actualizar repechaje» para rehacerlo.` +
        (lost.length > 0 ? ` Anotá lo que estaba programado, porque hay que volver a cargarlo: ${lost.join("; ")}.` : ""),
    )
  }
  return true
}

// Aplica contra la DB lo que calcula lib/circuito/syncBracketSlots.ts:
// recalcula todos los lugares derivados del cuadro (main + repechaje) desde
// los resultados cargados. Idempotente — ver comentario en computeSlotUpdates.
// Devuelve true si escribió algo.
export async function syncCircuitoBracketSlots(
  supabase: AdminClient,
  categoryId: string,
  format: DrawFormatKind,
): Promise<boolean> {
  const [{ data: participantRows, error: participantsError }, { data: matchRows, error: matchesError }, rules] =
    await Promise.all([
      supabase.from("circuito_participants").select("id, seed, player_id, player_2_id, display_name").eq("category_id", categoryId),
      supabase.from("circuito_matches").select("*").eq("category_id", categoryId),
      format === "single_elimination" ? undefined : readZoneRules(supabase, categoryId),
    ])
  if (participantsError) throw new Error(`Error al leer participantes: ${participantsError.message}`)
  if (matchesError) throw new Error(`Error al leer el cuadro: ${matchesError.message}`)
  const pending = toConfirmIds(participantRows ?? [])

  const participants: CircuitoParticipant[] = (participantRows ?? []).map((p) => ({ id: p.id, seed: p.seed }))
  const rows = (matchRows ?? []) as CircuitoMatchRow[]
  const rowsById = new Map(rows.map((r) => [r.id, r]))

  const updates = computeSlotUpdates(format, participants, rows.map(toBracketSlotMatch), pending, rules)
  for (const update of updates) {
    const row = rowsById.get(update.matchId)
    const resultReset = update.clearResult
      ? {
          score: null,
          winner_id: null,
          is_walkover: false,
          // La columna es de la migración 026: solo se toca si estaba marcada.
          ...(row?.is_retirement && { is_retirement: false }),
          status: row?.scheduled_date ? ("scheduled" as const) : ("pending" as const),
        }
      : {}
    const { error } = await supabase
      .from("circuito_matches")
      .update({ participant_a_id: update.participantAId, participant_b_id: update.participantBId, ...resultReset })
      .eq("id", update.matchId)
    if (error) throw new Error(`Error al actualizar el cuadro: ${error.message}`)
  }
  return updates.length > 0
}

const MAX_SYNC_PASSES = 5

// Eliminación simple: deja al día el cuadro y su repechaje. Una sola pasada no
// alcanza al corregir un resultado ya cargado: borrar un resultado que dejó de
// valer puede cambiar la forma del repechaje y quién avanza en sus rondas
// siguientes. Se repite hasta que una pasada no escribe nada.
export async function syncSingleEliminationBracket(supabase: AdminClient, categoryId: string): Promise<void> {
  for (let pass = 0; pass < MAX_SYNC_PASSES; pass++) {
    const reshaped = await ensureRepechajeStructure(supabase, categoryId)
    const moved = await syncCircuitoBracketSlots(supabase, categoryId, "single_elimination")
    if (!reshaped && !moved) return
  }
  throw new Error(`El repechaje no quedó estable después de ${MAX_SYNC_PASSES} pasadas. Volvé a intentarlo.`)
}

/**
 * Antes de un cambio que pone al día el repechaje: lanza LostScheduleError si desaparecerían
 * partidos con día, hora o sede cargados. No escribe nada. `result`: el que se está por
 * guardar; `confirmingId`: el inscripto "A confirmar" que se está por completar.
 */
export async function assertNoRepechajeScheduleLoss(
  supabase: AdminClient,
  categoryId: string,
  change: { result?: { matchId: string; winnerId: string; score: string }; confirmingId?: string } = {},
): Promise<void> {
  const [participants, matches] = await Promise.all([
    supabase.from("circuito_participants").select("id, seed, player_id, player_2_id, display_name").eq("category_id", categoryId),
    supabase.from("circuito_matches").select("*").eq("category_id", categoryId),
  ])
  if (participants.error || matches.error) throw new Error("No se pudo leer la categoría. No se cambió nada: probá de nuevo.")
  const toConfirm = toConfirmIds(participants.data ?? [])
  if (change.confirmingId) toConfirm.delete(change.confirmingId)
  const { result } = change
  const rows = ((matches.data ?? []) as CircuitoMatchRow[]).map((row) => ({
    ...toScheduledMatch(row),
    ...(row.id === result?.matchId && { winnerId: result.winnerId, score: result.score }),
  }))
  assertNoSchedules(
    lostRepechajeSchedules(
      (participants.data ?? []).map((p) => ({ id: p.id, seed: p.seed })),
      rows,
      toConfirm,
      MAX_SYNC_PASSES,
    ),
  )
}

// Torneos de 2026 (desde 2027, drawSeeding.ts).
// Cabezas de serie desde el ranking vigente de la categoría
// (reglas-circuito-del-parque.md, "Seeding"): el ranking del año de la
// edición; si todavía no hay ranking de ese año, el final del año anterior.
// Se guardan en circuito_participants.seed antes de armar el cuadro.
async function assignSeedsForCategory(supabase: AdminClient, categoryId: string): Promise<void> {
  const { data: category, error: categoryError } = await supabase
    .from("circuito_categories")
    .select("slug, circuito_editions!inner(year, month)")
    .eq("id", categoryId)
    .maybeSingle()
  if (categoryError || !category) throw new Error("No se encontró la categoría.")
  const { year, month } = (category as unknown as { circuito_editions: { year: number; month: number } }).circuito_editions

  // Ranking "hasta ese momento": solo los torneos de meses anteriores de este
  // año (ni este torneo ni los siguientes). Si todavía no hay ninguno, el
  // ranking final del año anterior (reglas-circuito-del-parque.md, "Seeding").
  let ranking = await getAnnualCircuitRanking(year, category.slug, month)
  if (ranking.entries.length === 0) ranking = await getAnnualCircuitRanking(year - 1, category.slug)

  const { data: participantRows, error } = await supabase
    .from("circuito_participants")
    .select("id, player_id, player_2_id")
    .eq("category_id", categoryId)
  if (error) throw new Error(`Error al leer participantes: ${error.message}`)

  const seeds = assignSeedsFromRanking(
    (participantRows ?? []).map((p) => ({ id: p.id, playerId: p.player_id, player2Id: p.player_2_id })),
    ranking.entries.map((e) => e.playerId),
    CIRCUITO_FORMAT_SPEC.seededCount,
  )
  for (const [participantId, seed] of seeds) {
    const { error: seedError } = await supabase.from("circuito_participants").update({ seed }).eq("id", participantId)
    if (seedError) throw new Error(`Error al asignar cabezas de serie: ${seedError.message}`)
  }
}

// Desde 2027: los preclasificados que preparó prepareDrawSeeding.
async function applyDrawSeeding(supabase: AdminClient, categoryId: string, seeding: ReadonlyMap<string, number>): Promise<void> {
  const { data, error } = await supabase.from("circuito_participants").select("id, player_id, seed").eq("category_id", categoryId)
  if (error) throw new Error(`Error al leer participantes: ${error.message}`)
  for (const p of data ?? []) {
    const seed = (p.player_id && seeding.get(p.player_id)) || null
    if (seed === p.seed) continue
    const { error: seedError } = await supabase.from("circuito_participants").update({ seed }).eq("id", p.id)
    if (seedError) throw new Error(`Error al asignar los preclasificados: ${seedError.message}`)
  }
}

/** Sortea por primera vez. `choices`: lo que eligió el organizador para los preclasificados (drawSeeding.ts). */
export async function generateAndPersistCircuitoBracket(categoryId: string, choices: SeedChoice[] = []): Promise<void> {
  const supabase = createAdminClient()

  const { data: existing } = await supabase
    .from("circuito_matches")
    .select("id")
    .eq("category_id", categoryId)
    .limit(1)
  if (existing && existing.length > 0) {
    throw new Error("El cuadro de esta categoría ya fue generado.")
  }

  await drawBracket(supabase, categoryId, await prepareDrawSeeding(supabase, categoryId, { redraw: false, choices }))
}

// `seeding` null: torneo de 2026, con el ranking anual.
async function drawBracket(supabase: AdminClient, categoryId: string, seeding: ReadonlyMap<string, number> | null): Promise<void> {
  if (seeding) await applyDrawSeeding(supabase, categoryId, seeding)
  else await assignSeedsForCategory(supabase, categoryId)

  const { data: participantRows, error } = await supabase
    .from("circuito_participants")
    .select("id, seed")
    .eq("category_id", categoryId)

  if (error) throw new Error(`Error al leer participantes: ${error.message}`)

  const participants: CircuitoParticipant[] = (participantRows ?? []).map((p) => ({
    id: p.id,
    seed: p.seed,
  }))

  const bracket = generateBracket(participants, CIRCUITO_FORMAT_SPEC, Math.random)

  // Si esto falla (ej. otro admin generó el mismo cuadro en paralelo y chocó
  // con el índice único de position) no hay nada propio que deshacer.
  await insertCircuitoBracket(supabase, categoryId, "main", bracket)

  // Supabase JS no tiene transacciones: si falla algún paso posterior, se
  // deshace a mano lo insertado para no dejar un cuadro a medio armar (que
  // además bloquearía volver a generarlo).
  try {
    const { error: updateError } = await supabase
      .from("circuito_categories")
      .update({ draw_size: participants.length })
      .eq("id", categoryId)
    if (updateError) throw new Error(`Error al fijar draw_size: ${updateError.message}`)

    if (bracket.format === "single_elimination") await ensureRepechajeStructure(supabase, categoryId)
    await syncCircuitoBracketSlots(supabase, categoryId, bracket.format)
  } catch (e) {
    await supabase.from("circuito_matches").delete().eq("category_id", categoryId)
    await supabase.from("circuito_categories").update({ draw_size: null }).eq("id", categoryId)
    throw e
  }
}

// Cambiar los inscriptos con el cuadro ya armado obliga a rehacer el sorteo
// (los lugares dependen de la cantidad). Solo se puede mientras no haya
// resultados cargados: tirar el cuadro borraría partidos jugados. Si hay partidos
// con día, hora o sede cargados lanza LostScheduleError, salvo con `confirmedLoss`.
export async function assertBracketResettable(supabase: AdminClient, categoryId: string, confirmedLoss: boolean): Promise<boolean> {
  const { data, error } = await supabase.from("circuito_matches").select("*").eq("category_id", categoryId)
  if (error) throw new Error(`Error al leer el cuadro: ${error.message}`)
  const rows = (data ?? []) as CircuitoMatchRow[]
  if (rows.length === 0) return false
  if (!canReorderBracket(rows.map(toBracketSlotMatch))) {
    throw new Error("Ya hay resultados cargados: no se pueden cambiar los participantes de este cuadro.")
  }
  if (!confirmedLoss) assertNoSchedules(rows.map(readSchedule))
  return true
}

// Borra el cuadro (sin resultados) y lo vuelve a sortear con los inscriptos
// actuales. Con menos de 4 inscriptos queda sin cuadro, listo para generarlo
// de nuevo desde el panel. Los intercambios manuales previos se pierden.
// `seeding` es lo que devolvió prepareDrawSeeding antes de cambiar los inscriptos. Quien
// llama ya pasó por assertBracketResettable: lo programado se borra sin volver a avisar.
export async function regenerateCircuitoBracket(categoryId: string, seeding: ReadonlyMap<string, number> | null): Promise<void> {
  const supabase = createAdminClient()
  await assertBracketResettable(supabase, categoryId, true)

  const { error: matchesError } = await supabase.from("circuito_matches").delete().eq("category_id", categoryId)
  if (matchesError) throw new Error(`Error al rehacer el cuadro: ${matchesError.message}`)
  const { error: categoryError } = await supabase
    .from("circuito_categories")
    .update({ draw_size: null })
    .eq("id", categoryId)
  if (categoryError) throw new Error(`Error al rehacer el cuadro: ${categoryError.message}`)
  await supabase.from("circuito_participants").update({ seed: null }).eq("category_id", categoryId)

  const { count } = await supabase
    .from("circuito_participants")
    .select("id", { count: "exact", head: true })
    .eq("category_id", categoryId)
  if ((count ?? 0) >= 4) await drawBracket(supabase, categoryId, seeding)
}

export async function getCircuitoDrawFormat(categoryId: string) {
  const supabase = createAdminClient()
  const { data: category, error } = await supabase
    .from("circuito_categories")
    .select("draw_size")
    .eq("id", categoryId)
    .maybeSingle()

  if (error || !category?.draw_size) return null
  return selectDrawRule(category.draw_size, CIRCUITO_FORMAT_SPEC)
}
