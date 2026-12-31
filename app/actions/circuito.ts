"use server"

import { revalidatePath } from "next/cache"
import { SimilarPlayersError } from "@/lib/players/similarNames"
import { isRequestFromAdmin } from "@/lib/auth/requireAdmin"
import { SeedTieError, type SeedChoice, type SeedTie } from "@/lib/circuito/drawSeeding"
import type { ZoneTieChoice } from "@/lib/circuito/zoneTable"
import { LostScheduleError } from "@/lib/circuito/matchSchedule"
import { matchSchedulesSchema, type MatchScheduleInput } from "@/lib/circuito/matchScheduleSchema"
import { seedChoicesSchema } from "@/lib/circuito/seedChoiceSchema"
import { LostResultsError } from "@/lib/circuito/zoneTies"
import { tieChoiceSchema } from "@/lib/circuito/zoneTieSchema"
import { addCategoryToEdition } from "@/lib/data/circuito/categories"
import { createCircuitoEdition } from "@/lib/data/circuito/editions"
import { addCircuitoParticipant, addCircuitoToConfirmParticipant, confirmCircuitoParticipant, createPlayerByName, removeCircuitoParticipant, renameCircuitoParticipant, mergeParticipantIntoExistingPlayer } from "@/lib/data/circuito/participants"
import { generateAndPersistCircuitoBracket } from "@/lib/data/circuito/bracket"
import { revalidateCategory, revalidateTournamentPages } from "@/lib/data/circuito/revalidate"
import { saveMatchSchedules } from "@/lib/data/circuito/matchSchedule"
import { creditCoinsLater } from "@/lib/data/parque-coin/credit"
import { giveWinOverToConfirm, rebuildCircuitoRepechaje, refreshRepechajeStructure, resolveCircuitoZoneTie, submitCircuitoMatchResult, swapCircuitoParticipants } from "@/lib/data/circuito/matches"

type ActionResult = { ok: true } | { ok: false; error: string }

const UNAUTHORIZED: ActionResult = { ok: false, error: "No autorizado." }

// Lo que sortea puede encontrar un empate en el Ranking (S2): vuelven los empates, el
// panel pregunta quién va antes y repite la acción con `seedChoices`.
// `lostSchedule`: el cambio borraría partidos con día, hora o sede ya cargados (H2); el
// panel lo avisa y repite la acción con `confirmedLoss`.
type DrawActionResult = { ok: true } | { ok: false; error: string; ties?: SeedTie[]; lostSchedule?: string[] }

const INVALID_CHOICES: DrawActionResult = { ok: false, error: "La elección no es válida. Actualizá la página y probá de nuevo." }

function drawFailure(e: unknown, fallback: string): DrawActionResult {
  return { ok: false, error: errorMessage(e, fallback), ...(e instanceof SeedTieError && { ties: e.ties }), ...lostSchedule(e) }
}

// Un cambio en la zona puede borrar semifinales o final ya cargadas (S5): vuelven cuáles,
// el panel lo avisa y repite la acción con `confirmedLoss`.
type ZoneActionResult = { ok: true } | { ok: false; error: string; lostResults?: string[]; lostSchedule?: string[] }
type ScheduleActionResult = { ok: true } | { ok: false; error: string; lostSchedule?: string[] }

function zoneFailure(e: unknown, fallback: string): ZoneActionResult {
  return { ok: false, error: errorMessage(e, fallback), ...(e instanceof LostResultsError && { lostResults: e.results }), ...lostSchedule(e) }
}

const lostSchedule = (e: unknown) => (e instanceof LostScheduleError ? { lostSchedule: e.matches } : {})

function scheduleFailure(e: unknown, fallback: string): ScheduleActionResult {
  return { ok: false, error: errorMessage(e, fallback), ...lostSchedule(e) }
}

function errorMessage(e: unknown, fallback: string): string {
  return e instanceof Error ? e.message : fallback
}

export async function createCircuitoEditionAction(
  slug: string,
  name: string,
  month: number,
  year: number,
): Promise<ActionResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  if (!slug.trim() || !name.trim()) return { ok: false, error: "Slug y nombre son obligatorios." }
  if (month < 1 || month > 12) return { ok: false, error: "El mes debe estar entre 1 y 12." }

  try {
    await createCircuitoEdition({ slug: slug.trim(), name: name.trim(), month, year })
  } catch (e) {
    return { ok: false, error: errorMessage(e, "Error al crear la edición.") }
  }

  revalidatePath("/panel-circuito/mensual")
  // Página pública de la edición nueva (si alguien la visitó antes, quedó cacheado el 404).
  revalidatePath(`/circuito-del-parque/torneos/${slug.trim()}`)
  revalidateTournamentPages()
  revalidatePath("/")
  return { ok: true }
}

export async function addCircuitoParticipantAction(
  categoryId: string,
  playerId: string,
  player2Id: string | null,
  editionSlug: string,
  categorySlug: string,
  seedChoices: SeedChoice[] = [],
  confirmedLoss = false,
): Promise<DrawActionResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  if (!playerId) return { ok: false, error: "Elegí un jugador." }
  const choices = seedChoicesSchema.safeParse(seedChoices)
  if (!choices.success) return INVALID_CHOICES

  try {
    await addCircuitoParticipant({ categoryId, playerId, player2Id, seedChoices: choices.data, confirmedLoss: confirmedLoss === true })
  } catch (e) {
    return drawFailure(e, "Error al agregar el participante.")
  }

  revalidatePath(`/panel-circuito/mensual/${editionSlug}/${categorySlug}`)
  // Página pública de la categoría (inscriptos, cuadro) y de la edición (categorías con cuadro y su estado).
  revalidatePath(`/circuito-del-parque/torneos/${editionSlug}/${categorySlug}`)
  revalidatePath(`/circuito-del-parque/torneos/${editionSlug}`)
  revalidateTournamentPages()
  revalidatePath("/")
  return { ok: true }
}

// Reserva un lugar "A confirmar" (todavía no se sabe quién juega).
export async function addCircuitoToConfirmAction(
  categoryId: string,
  editionSlug: string,
  categorySlug: string,
  seedChoices: SeedChoice[] = [],
  confirmedLoss = false,
): Promise<DrawActionResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  const choices = seedChoicesSchema.safeParse(seedChoices)
  if (!choices.success) return INVALID_CHOICES
  try {
    await addCircuitoToConfirmParticipant(categoryId, choices.data, confirmedLoss === true)
  } catch (e) {
    return drawFailure(e, "Error al agregar el lugar a confirmar.")
  }
  revalidateCategory(editionSlug, categorySlug)
  return { ok: true }
}

// Completa un lugar "A confirmar" con el jugador (o la pareja) real.
export async function confirmCircuitoParticipantAction(
  participantId: string,
  playerId: string,
  player2Id: string | null,
  editionSlug: string,
  categorySlug: string,
  confirmedLoss = false,
): Promise<ScheduleActionResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  creditCoinsLater()
  if (!playerId) return { ok: false, error: "Elegí un jugador." }
  // Se revalida aunque falle: el jugador puede haber quedado confirmado y haber
  // fallado recién el repechaje o el ranking.
  let failure: ScheduleActionResult | null = null
  try {
    await confirmCircuitoParticipant({ participantId, playerId, player2Id, confirmedLoss: confirmedLoss === true })
  } catch (e) {
    failure = scheduleFailure(e, "Error al confirmar el jugador.")
  }
  revalidateCategory(editionSlug, categorySlug)
  return failure ?? { ok: true }
}

// No se pudo confirmar al rival: se le da el partido por ganado al otro.
export async function giveWinOverToConfirmAction(
  matchId: string,
  editionSlug: string,
  categorySlug: string,
  confirmedLoss = false,
): Promise<ScheduleActionResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  creditCoinsLater()
  // Se revalida aunque falle: el resultado puede haber quedado guardado y haber
  // fallado recién el recálculo del ranking.
  let failure: ScheduleActionResult | null = null
  try {
    await giveWinOverToConfirm(matchId, confirmedLoss === true)
  } catch (e) {
    failure = scheduleFailure(e, "Error al dar el partido por ganado.")
  }
  revalidateCategory(editionSlug, categorySlug)
  return failure ?? { ok: true }
}

export async function removeCircuitoParticipantAction(
  participantId: string,
  editionSlug: string,
  categorySlug: string,
  seedChoices: SeedChoice[] = [],
  confirmedLoss = false,
): Promise<DrawActionResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  const choices = seedChoicesSchema.safeParse(seedChoices)
  if (!choices.success) return INVALID_CHOICES
  try {
    await removeCircuitoParticipant(participantId, choices.data, confirmedLoss === true)
  } catch (e) {
    return drawFailure(e, "Error al borrar el participante.")
  }

  revalidatePath(`/panel-circuito/mensual/${editionSlug}/${categorySlug}`)
  // Página pública de la categoría (inscriptos, cuadro) y de la edición (categorías con cuadro y su estado).
  revalidatePath(`/circuito-del-parque/torneos/${editionSlug}/${categorySlug}`)
  revalidatePath(`/circuito-del-parque/torneos/${editionSlug}`)
  revalidateTournamentPages()
  revalidatePath("/")
  return { ok: true }
}

export async function generateCircuitoBracketAction(
  categoryId: string,
  editionSlug: string,
  categorySlug: string,
  seedChoices: SeedChoice[] = [],
): Promise<DrawActionResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  const choices = seedChoicesSchema.safeParse(seedChoices)
  if (!choices.success) return INVALID_CHOICES
  try {
    await generateAndPersistCircuitoBracket(categoryId, choices.data)
  } catch (e) {
    return drawFailure(e, "Error al generar el cuadro.")
  }

  revalidatePath(`/panel-circuito/mensual/${editionSlug}/${categorySlug}`)
  // Página pública de la categoría (inscriptos, cuadro) y de la edición (categorías con cuadro y su estado).
  revalidatePath(`/circuito-del-parque/torneos/${editionSlug}/${categorySlug}`)
  revalidatePath(`/circuito-del-parque/torneos/${editionSlug}`)
  revalidateTournamentPages()
  revalidatePath("/")
  return { ok: true }
}

export async function submitCircuitoMatchResultAction(
  matchId: string,
  score: string,
  isWalkover: boolean,
  editionSlug: string,
  categorySlug: string,
  confirmedLoss = false,
): Promise<ZoneActionResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  creditCoinsLater()
  if (!score.trim()) return { ok: false, error: "Ingresá el score." }

  // Se revalida aunque falle: el resultado puede haber quedado guardado y haber
  // fallado recién el recálculo del ranking.
  let failure: ZoneActionResult | null = null
  try {
    await submitCircuitoMatchResult(matchId, score.trim(), isWalkover, confirmedLoss === true)
  } catch (e) {
    failure = zoneFailure(e, "Error al guardar el resultado.")
  }

  revalidatePath(`/panel-circuito/mensual/${editionSlug}/${categorySlug}`)
  // Páginas públicas: cuadro de la categoría, torneo y ranking (los puntos se
  // recalculan al guardar el resultado).
  revalidatePath(`/circuito-del-parque/torneos/${editionSlug}/${categorySlug}`)
  revalidatePath(`/circuito-del-parque/torneos/${editionSlug}`)
  revalidateTournamentPages()
  revalidatePath("/")
  return failure ?? { ok: true }
}

/** Día, hora y sede de varios partidos de una categoría (H2). No toca resultados ni el cuadro. */
export async function saveCircuitoSchedulesAction(
  schedules: MatchScheduleInput[],
  editionSlug: string,
  categorySlug: string,
): Promise<ActionResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  const parsed = matchSchedulesSchema.safeParse(schedules)
  if (!parsed.success) return { ok: false, error: `${parsed.error.issues[0].message} No se guardó nada.` }
  let result: ActionResult
  try {
    result = await saveMatchSchedules("monthly", parsed.data)
  } catch (e) {
    result = { ok: false, error: errorMessage(e, "No se pudo guardar. Probá de nuevo.") }
  }
  // También si falló: algunos partidos pueden haber quedado guardados.
  revalidateCategory(editionSlug, categorySlug)
  return result
}

/** Quién pasa en un empate de zona de tres o más (S5, desde 2027). */
export async function resolveCircuitoZoneTieAction(
  categoryId: string,
  choice: ZoneTieChoice,
  editionSlug: string,
  categorySlug: string,
  confirmedLoss = false,
): Promise<ZoneActionResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  creditCoinsLater()
  const parsed = tieChoiceSchema.safeParse({ categoryId, ...choice })
  if (!parsed.success) return { ok: false, error: "La elección no es válida. Actualizá la página y probá de nuevo." }
  const { categoryId: id, ...picked } = parsed.data

  // Se revalida aunque falle: la elección puede haber quedado guardada.
  let failure: ZoneActionResult | null = null
  try {
    await resolveCircuitoZoneTie(id, picked, confirmedLoss === true)
  } catch (e) {
    failure = zoneFailure(e, "No se pudo guardar quién pasa.")
  }
  revalidateCategory(editionSlug, categorySlug)
  return failure ?? { ok: true }
}

// Jugadores parecidos al nombre que se quiso cargar: la UI pregunta si es el mismo.
export type SimilarPlayer = { id: string; displayName: string; match: "same" | "similar"; slot?: number }
type ActionResultWithSimilar = ActionResult | { ok: false; error: string; similar: SimilarPlayer[] }

export async function createCircuitoPlayerAction(
  fullName: string,
  force = false,
): Promise<
  { ok: true; player: { id: string; displayName: string } } | { ok: false; error: string; similar?: SimilarPlayer[] }
> {
  if (!(await isRequestFromAdmin())) return { ok: false, error: "No autorizado." }
  try {
    const player = await createPlayerByName(fullName, force)
    return { ok: true, player }
  } catch (e) {
    if (e instanceof SimilarPlayersError) return { ok: false, error: e.message, similar: e.similar }
    return { ok: false, error: errorMessage(e, "Error al crear el jugador.") }
  }
}

export async function swapCircuitoParticipantsAction(
  categoryId: string,
  participantAId: string,
  participantBId: string,
  editionSlug: string,
  categorySlug: string,
  bracket: "main" | "repechaje" = "main",
): Promise<ActionResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  try {
    await swapCircuitoParticipants(categoryId, participantAId, participantBId, bracket)
  } catch (e) {
    return { ok: false, error: errorMessage(e, "Error al mover los participantes.") }
  }

  revalidatePath(`/panel-circuito/mensual/${editionSlug}/${categorySlug}`)
  // Página pública de la categoría (inscriptos, cuadro) y de la edición (categorías con cuadro y su estado).
  revalidatePath(`/circuito-del-parque/torneos/${editionSlug}/${categorySlug}`)
  revalidatePath(`/circuito-del-parque/torneos/${editionSlug}`)
  revalidateTournamentPages()
  revalidatePath("/")
  return { ok: true }
}

export async function addCircuitoCategoryAction(
  editionId: string,
  editionSlug: string,
  name: string,
  type: "single" | "dobles",
): Promise<ActionResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  if (type !== "single" && type !== "dobles") return { ok: false, error: "Elegí single o dobles." }
  try {
    await addCategoryToEdition({ editionId, name, type })
  } catch (e) {
    return { ok: false, error: errorMessage(e, "Error al crear la categoría.") }
  }

  revalidatePath(`/panel-circuito/mensual/${editionSlug}`)
  revalidatePath(`/circuito-del-parque/torneos/${editionSlug}`)
  revalidateTournamentPages()
  revalidatePath("/")
  return { ok: true }
}

export async function renameCircuitoParticipantAction(
  participantId: string,
  names: string[],
  editionSlug: string,
  categorySlug: string,
  force = false,
): Promise<ActionResultWithSimilar> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  try {
    await renameCircuitoParticipant(participantId, names, force)
  } catch (e) {
    if (e instanceof SimilarPlayersError) return { ok: false, error: e.message, similar: e.similar }
    return { ok: false, error: errorMessage(e, "Error al guardar el nombre.") }
  }

  revalidatePath(`/panel-circuito/mensual/${editionSlug}/${categorySlug}`)
  revalidatePath(`/circuito-del-parque/torneos/${editionSlug}/${categorySlug}`)
  revalidatePath(`/circuito-del-parque/torneos/${editionSlug}`)
  revalidateTournamentPages()
  revalidatePath("/")
  // El nombre de la ficha es el mismo que se ve en los equipos de la Liga.
  revalidatePath("/ligas-invierno-verano", "layout")
  return { ok: true }
}

export async function rebuildCircuitoRepechajeAction(
  categoryId: string,
  editionSlug: string,
  categorySlug: string,
  confirmedLoss = false,
): Promise<ScheduleActionResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  creditCoinsLater()
  try {
    await rebuildCircuitoRepechaje(categoryId, confirmedLoss === true)
  } catch (e) {
    return scheduleFailure(e, "Error al rehacer el repechaje.")
  }

  revalidatePath(`/panel-circuito/mensual/${editionSlug}/${categorySlug}`)
  revalidatePath(`/circuito-del-parque/torneos/${editionSlug}/${categorySlug}`)
  revalidatePath(`/circuito-del-parque/torneos/${editionSlug}`)
  revalidateTournamentPages()
  revalidatePath("/")
  return { ok: true }
}

// Recalcula los lugares del repechaje desde los resultados ya cargados (no
// borra nada). Devuelve el motivo si no pudo.
export async function refreshCircuitoRepechajeAction(
  categoryId: string,
  editionSlug: string,
  categorySlug: string,
  confirmedLoss = false,
): Promise<ScheduleActionResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  creditCoinsLater()
  let result: Awaited<ReturnType<typeof refreshRepechajeStructure>>
  try {
    result = await refreshRepechajeStructure(categoryId, confirmedLoss === true)
  } catch (e) {
    return scheduleFailure(e, "No se pudo actualizar el repechaje.")
  }
  if (!result.ok) return { ok: false, error: result.message ?? "No se pudo actualizar el repechaje." }

  revalidatePath(`/panel-circuito/mensual/${editionSlug}/${categorySlug}`)
  revalidatePath(`/circuito-del-parque/torneos/${editionSlug}/${categorySlug}`)
  revalidatePath(`/circuito-del-parque/torneos/${editionSlug}`)
  revalidateTournamentPages()
  revalidatePath("/")
  return { ok: true }
}

// "Es la misma persona" en el cartel de nombre repetido: la inscripción pasa a
// usar la ficha ya existente (se unifican, se suman sus puntos).
export async function mergeParticipantPlayerAction(
  participantId: string,
  slot: number,
  keepPlayerId: string,
  editionSlug: string,
  categorySlug: string,
): Promise<ActionResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  creditCoinsLater()
  try {
    await mergeParticipantIntoExistingPlayer(participantId, slot, keepPlayerId)
  } catch (e) {
    return { ok: false, error: errorMessage(e, "Error al unificar las jugadoras.") }
  }

  revalidatePath(`/panel-circuito/mensual/${editionSlug}/${categorySlug}`)
  revalidatePath(`/circuito-del-parque/torneos/${editionSlug}/${categorySlug}`)
  revalidatePath(`/circuito-del-parque/torneos/${editionSlug}`)
  revalidateTournamentPages()
  revalidatePath("/")
  // La unificación mueve la ficha también en equipos y canchas de la Liga.
  revalidatePath("/ligas-invierno-verano", "layout")
  return { ok: true }
}
