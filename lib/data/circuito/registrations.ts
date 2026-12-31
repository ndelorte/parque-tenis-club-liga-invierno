// Inscripción online del Circuito (migración 029). Las dos tablas son privadas
// (guardan el número de contacto): se leen y escriben solo con la service role.
// Lo que devuelven getCircuitoRegistrations y getAmericanoRegistrations es para el
// panel; una página pública nunca puede usarlo.

import { americanoCategoryRows } from "@/lib/circuito/americanoPages"
import type { AmericanoKind } from "@/lib/circuito/americanos"
import { SeedTieError, type SeedChoice, type SeedTie } from "@/lib/circuito/drawSeeding"
import { LostScheduleError } from "@/lib/circuito/matchSchedule"
import { MIGRATION_036_MESSAGE } from "@/lib/circuito/pendingMigrations"
import { issuesByField } from "@/lib/circuito/registration/form"
import {
  REGISTRATION_CHECK_FIELDS,
  REGISTRATION_CLOSED,
  REGISTRATION_NOT_SENT,
} from "@/lib/circuito/registration/messages"
import { buildCircuitoRegistrationSchema, type RegistrationCategoryOption } from "@/lib/circuito/registration/schema"
import type { RegistrationStatus, RegistrationTarget } from "@/lib/circuito/registration/types"
import { acceptsRegistration } from "@/lib/circuito/registrationOpen"
import { fetchAllRows } from "@/lib/data/fetchAll"
import { isMissingColumnError } from "@/lib/playoffs/migration021"
import { isMissingTableError } from "@/lib/playoffs/migration022"
import { createAdminClient } from "@/lib/supabase/admin"
import type { Database } from "@/lib/supabase/types"
import { getPublicAmericanoBySlug } from "./americanos"
import { getCircuitoCategoriesForEdition } from "./categories"
import { getEditionForRegistration } from "./editions"
import { addCircuitoParticipant } from "./participants"

export type CreateRegistrationResult =
  | { ok: true }
  | { ok: false; error: string; fieldErrors?: Record<string, string> }

interface OpenEvent {
  open: boolean
  categories: RegistrationCategoryOption[]
  // Los vínculos con los que se guarda: a una edición mensual o a un americano, nunca a los dos.
  owner: { edition_id: string } | { americano_id: string }
  entryLink: (categoryId: string) => { category_id: string } | { americano_category_id: string }
}

// A qué se inscribe, leído con la clave pública. null: no existe.
async function readEvent({ type, slug }: RegistrationTarget): Promise<OpenEvent | null> {
  if (type === "americano") {
    const americano = await getPublicAmericanoBySlug(slug)
    return (
      americano && {
        open: acceptsRegistration(americano),
        categories: americanoCategoryRows(americano),
        owner: { americano_id: americano.id },
        entryLink: (id) => ({ americano_category_id: id }),
      }
    )
  }
  const edition = await getEditionForRegistration(slug)
  if (!edition) return null
  const open = acceptsRegistration(edition)
  return {
    open,
    categories: open ? await getCircuitoCategoriesForEdition(edition.id) : [],
    owner: { edition_id: edition.id },
    entryLink: (id) => ({ category_id: id }),
  }
}

/**
 * Alta de una inscripción pendiente, a un torneo mensual o a un americano. Revalida todo contra
 * la base: que tenga la inscripción abierta, que las categorías sean suyas y los datos. El
 * estado y la marca de "pagó" no se pueden mandar: los pone la base.
 *
 * Es para la action pública del formulario, que suma el freno de envíos (X3).
 */
export async function createCircuitoRegistration(target: RegistrationTarget, input: unknown): Promise<CreateRegistrationResult> {
  let event: OpenEvent | null
  try {
    event = await readEvent(target)
  } catch {
    console.error("No se guardó una inscripción del Circuito: no se pudo leer el torneo")
    return { ok: false, error: REGISTRATION_NOT_SENT }
  }
  if (!event?.open) return { ok: false, error: REGISTRATION_CLOSED }
  const { categories, owner, entryLink } = event
  if (categories.length === 0) return { ok: false, error: REGISTRATION_NOT_SENT }

  const parsed = buildCircuitoRegistrationSchema(categories).safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: REGISTRATION_CHECK_FIELDS, fieldErrors: issuesByField(parsed.error.issues) }
  }
  const { playerName, contactPhone, entries } = parsed.data

  const supabase = createAdminClient()
  const { data: registration, error } = await supabase
    .from("circuito_registrations")
    .insert({ ...owner, player_name: playerName, contact_phone: contactPhone })
    .select("id")
    .single()
  if (error || !registration) return notSent(error)

  const { error: entriesError } = await supabase.from("circuito_registration_categories").insert(
    entries.map((entry) => ({
      registration_id: registration.id,
      ...entryLink(entry.categoryId),
      partner_name: entry.partnerName,
    })),
  )
  if (entriesError) {
    // Sin categorías no sirve, y dejaría guardado un número de contacto suelto.
    const { error: cleanupError } = await supabase.from("circuito_registrations").delete().eq("id", registration.id)
    if (cleanupError)
      console.error("Quedó guardada una inscripción del Circuito sin categorías:", cleanupError.code ?? "sin código")
    return notSent(entriesError)
  }
  return { ok: true }
}

// Solo el código: el detalle del error puede traer el nombre y el teléfono.
function notSent(error: { code?: string } | null): CreateRegistrationResult {
  console.error("No se guardó una inscripción del Circuito:", error?.code ?? "sin código")
  return { ok: false, error: REGISTRATION_NOT_SENT }
}

export interface CircuitoRegistration {
  id: string
  playerName: string
  contactPhone: string
  createdAt: string
  entries: {
    id: string
    categoryId: string
    partnerName: string | null
    status: RegistrationStatus
    paid: boolean
    // El inscripto que quedó al confirmar. null: sin confirmar, sin vínculo guardado, o se lo quitó
    // después de la categoría. undefined: falta la migración 031 y no se sabe.
    participantId?: string | null
  }[]
}

/** Inscripción a un americano. PRIVADA, igual que CircuitoRegistration. */
export interface AmericanoRegistration extends Omit<CircuitoRegistration, "entries"> {
  entries: (Omit<CircuitoRegistration["entries"][number], "participantId"> & {
    // Fichas con las que se confirmó (migración 036). categoryId es la del americano.
    playerIds: string[]
  })[]
}

interface RegistrationRow {
  id: string
  player_name: string
  contact_phone: string
  created_at: string
  circuito_registration_categories: {
    id: string
    category_id: string | null
    americano_category_id?: string | null
    partner_name: string | null
    status: RegistrationStatus
    paid: boolean
    participant_id?: string | null
    player_id?: string | null
    player_2_id?: string | null
  }[]
}

// Los envíos de un torneo, de una edición mensual o de un americano. Sin las migraciones
// que crean la tabla (029) o la columna (035) no hay ninguno.
async function readRegistrations(column: "edition_id" | "americano_id", id: string): Promise<RegistrationRow[]> {
  const supabase = createAdminClient()
  const { data, error } = await fetchAllRows<RegistrationRow>((from, to) =>
    supabase
      .from("circuito_registrations")
      // Con `*`, participant_id llega solo si se corrió la migración 031, y las fichas, la 036.
      .select("id, player_name, contact_phone, created_at, circuito_registration_categories(*)")
      .eq(column, id)
      .order("created_at")
      .order("id")
      .range(from, to),
  )
  if (isMissingTableError(error) || (column === "americano_id" && isMissingColumnError(error))) return []
  if (error || !data) throw new Error("No se pudieron leer las inscripciones.")
  return data
}

const sender = (row: RegistrationRow) => ({
  id: row.id,
  playerName: row.player_name,
  contactPhone: row.contact_phone,
  createdAt: row.created_at,
})

/**
 * Inscripciones de una edición, de la más vieja a la más nueva. PRIVADO: incluye
 * el número de contacto. Sin la migración 029 devuelve vacío; otro error se lanza,
 * para que el panel no muestre "sin inscripciones" cuando no las pudo leer.
 */
export async function getCircuitoRegistrations(editionId: string): Promise<CircuitoRegistration[]> {
  const rows = await readRegistrations("edition_id", editionId)
  return rows.map((row) => ({
    ...sender(row),
    entries: row.circuito_registration_categories.map((entry) => ({
      id: entry.id,
      categoryId: entry.category_id!, // la base exige una de las dos
      partnerName: entry.partner_name,
      status: entry.status,
      paid: entry.paid,
      participantId: entry.participant_id,
    })),
  }))
}

/** Lo mismo para un americano. PRIVADO: incluye el número de contacto. */
export async function getAmericanoRegistrations(americanoId: string): Promise<AmericanoRegistration[]> {
  const rows = await readRegistrations("americano_id", americanoId)
  return rows.map((row) => ({
    ...sender(row),
    entries: row.circuito_registration_categories.map((entry) => ({
      id: entry.id,
      categoryId: entry.americano_category_id!,
      partnerName: entry.partner_name,
      status: entry.status,
      paid: entry.paid,
      playerIds: [entry.player_id, entry.player_2_id].filter((id) => typeof id === "string"),
    })),
  }))
}

// ── Confirmar, rechazar y "pagó" ─────────────────────────────────────────────
// Cada fila es una categoría de un envío: se resuelven por separado (I7).

// `ties`: no se confirmó porque hay que elegir quién va antes en el sorteo (S2).
export type RegistrationWriteResult = { ok: true; notice?: string } | { ok: false; error: string; ties?: SeedTie[]; lostSchedule?: string[] }

const WRITE_FAILED: RegistrationWriteResult = { ok: false, error: "No se pudo guardar el cambio. Probá de nuevo." }

const ALREADY_RESOLVED = "Esta inscripción ya se había resuelto. Actualizá la página para ver cómo quedó."

type AdminClient = ReturnType<typeof createAdminClient>
type EntryUpdate = Database["public"]["Tables"]["circuito_registration_categories"]["Update"]

const entriesTable = (supabase: AdminClient) => supabase.from("circuito_registration_categories")
const now = () => new Date().toISOString()

function logWriteError(what: string, error: { code?: string }) {
  console.error(`${what}:`, error.code || "sin código")
}

/**
 * Pasa una inscripción de un estado a otro en una sola escritura. false: ya no
 * estaba en el primero (otro clic u otro admin llegó antes).
 */
async function changeStatus(
  supabase: AdminClient,
  entryId: string,
  from: RegistrationStatus,
  to: RegistrationStatus,
): Promise<boolean> {
  const update: EntryUpdate = { status: to, updated_at: now() }
  const { data, error } = await entriesTable(supabase).update(update).eq("id", entryId).eq("status", from).select("id")
  if (error) {
    logWriteError("No se cambió el estado de una inscripción del Circuito", error)
    throw new Error("No se pudo guardar el cambio. Probá de nuevo.")
  }
  return (data ?? []).length > 0
}

/** El inscripto de la categoría con exactamente esos jugadores, en cualquier orden. */
async function findParticipant(supabase: AdminClient, categoryId: string, playerIds: string[]): Promise<string | null> {
  const { data, error } = await supabase
    .from("circuito_participants")
    .select("id, player_id, player_2_id")
    .eq("category_id", categoryId)
  if (error) throw new Error("No se pudieron leer los inscriptos de la categoría. Probá de nuevo.")
  const same = (data ?? []).find((p) => {
    const ids = [p.player_id, p.player_2_id].filter(Boolean)
    return ids.length === playerIds.length && playerIds.every((id) => ids.includes(id))
  })
  return same?.id ?? null
}

/**
 * Confirma una inscripción y la deja como inscripto de su categoría, por el mismo
 * camino que la carga a mano (addCircuitoParticipant, I10). Las fichas las eligió el
 * admin: acá no se vincula a nadie por el nombre.
 *
 * Primero toma la inscripción (pendiente → confirmada en una sola escritura): si se
 * repite la confirmación, la segunda ya no la encuentra pendiente y no inscribe otra
 * vez. Si después no se puede inscribir, vuelve a quedar pendiente.
 */
export async function confirmCircuitoRegistrationEntry(input: {
  entryId: string
  playerId: string
  player2Id: string | null
  seedChoices?: SeedChoice[]
  confirmedLoss?: boolean
}): Promise<RegistrationWriteResult> {
  const supabase = createAdminClient()
  const { data, error } = await entriesTable(supabase)
    .select("id, status, category_id, circuito_categories(type)")
    .eq("id", input.entryId)
    .maybeSingle()
  if (error) {
    logWriteError("No se pudo leer una inscripción del Circuito", error)
    return WRITE_FAILED
  }
  if (!data) return { ok: false, error: "No se encontró la inscripción." }
  const entry = data as unknown as {
    status: RegistrationStatus
    category_id: string | null
    circuito_categories: { type: "single" | "dobles" } | null
  }
  if (entry.status === "confirmed") return { ok: true, notice: "Ya estaba confirmada." }
  if (entry.status === "rejected") return { ok: false, error: "Esta inscripción ya fue rechazada." }
  // Un americano no tiene cuadro ni inscriptos en circuito_participants.
  const categoryId = entry.category_id
  if (!categoryId) return { ok: false, error: "Esta inscripción es de un americano: no se confirma desde un torneo mensual." }

  const isDoubles = entry.circuito_categories?.type === "dobles"
  if (isDoubles && (!input.player2Id || input.player2Id === input.playerId)) {
    return { ok: false, error: "Elegí la ficha de cada integrante de la pareja." }
  }
  const player2Id = isDoubles ? input.player2Id : null
  const playerIds = [input.playerId, ...(player2Id ? [player2Id] : [])]

  if (!(await changeStatus(supabase, input.entryId, "pending", "confirmed"))) {
    return { ok: false, error: ALREADY_RESOLVED }
  }

  let participantId: string | null
  let notice: string | undefined
  try {
    participantId = await findParticipant(supabase, categoryId, playerIds)
  } catch (e) {
    return releaseEntry(supabase, input.entryId, e)
  }
  if (participantId) {
    // Ya está en la categoría (cargado a mano, por ejemplo): solo se vincula.
    notice = "Ya estaba entre los inscriptos de la categoría: no se lo agregó de nuevo."
  } else {
    try {
      const { id } = await addCircuitoParticipant({
        categoryId,
        playerId: input.playerId,
        player2Id,
        seedChoices: input.seedChoices,
        confirmedLoss: input.confirmedLoss,
      })
      participantId = id
    } catch (e) {
      // Puede haber quedado inscripto y haber fallado recién el sorteo nuevo.
      participantId = await findParticipant(supabase, categoryId, playerIds).catch(() => null)
      if (!participantId) return releaseEntry(supabase, input.entryId, e)
      notice = `Quedó entre los inscriptos, pero no se pudo rehacer el cuadro: revisá la categoría. ${reasonOf(e)}`
    }
  }

  const { error: linkError } = await entriesTable(supabase)
    .update({ participant_id: participantId, updated_at: now() } satisfies EntryUpdate)
    .eq("id", input.entryId)
  // Sin la migración 031 no hay dónde guardar el vínculo; la inscripción vale igual.
  if (linkError && !isMissingColumnError(linkError)) {
    logWriteError("No se guardó el vínculo de una inscripción del Circuito", linkError)
    notice = [notice, "Quedó confirmada, pero no se pudo guardar con qué inscripto: va a figurar sin vínculo."].filter(Boolean).join(" ")
  }
  return notice ? { ok: true, notice } : { ok: true }
}

/**
 * Confirma una inscripción a un americano: guarda en ella misma con qué fichas (migración
 * 036), en una sola escritura. No hay cuadro ni inscriptos en circuito_participants: los
 * confirmados son los que ofrece la carga de resultados.
 */
export async function confirmAmericanoRegistrationEntry(input: {
  entryId: string
  playerId: string
  player2Id: string | null
}): Promise<RegistrationWriteResult> {
  const supabase = createAdminClient()
  const { data, error } = await entriesTable(supabase)
    .select(
      "id, status, americano_category_id, circuito_registrations(americano_id), circuito_americano_categories(americano_id, circuito_americanos(kind))",
    )
    .eq("id", input.entryId)
    .maybeSingle()
  if (error) {
    logWriteError("No se pudo leer una inscripción a un americano", error)
    return WRITE_FAILED
  }
  if (!data) return { ok: false, error: "No se encontró la inscripción." }
  const entry = data as unknown as {
    status: RegistrationStatus
    americano_category_id: string | null
    circuito_registrations: { americano_id: string | null } | null
    circuito_americano_categories: { americano_id: string; circuito_americanos: { kind: AmericanoKind } | null } | null
  }
  if (entry.status === "confirmed") return { ok: true, notice: "Ya estaba confirmada." }
  if (entry.status === "rejected") return { ok: false, error: "Esta inscripción ya fue rechazada." }
  const category = entry.circuito_americano_categories
  const categoryId = entry.americano_category_id
  if (!categoryId || !category?.circuito_americanos) return { ok: false, error: "Esta inscripción no es de un americano." }
  // La base no lo impide (035): se valida acá.
  if (entry.circuito_registrations?.americano_id !== category.americano_id)
    return { ok: false, error: "La categoría de esta inscripción es de otro americano: no se puede confirmar." }

  const isPair = category.circuito_americanos.kind !== "single"
  if (isPair && (!input.player2Id || input.player2Id === input.playerId))
    return { ok: false, error: "Elegí la ficha de cada integrante de la pareja." }
  const player2Id = isPair ? input.player2Id : null
  const playerIds = [input.playerId, ...(player2Id ? [player2Id] : [])]

  // Igual que en un cuadro mensual, un jugador va una sola vez por categoría.
  const { data: confirmed, error: confirmedError } = await entriesTable(supabase)
    .select("id, player_id, player_2_id")
    .eq("americano_category_id", categoryId)
    .eq("status", "confirmed")
  if (isMissingColumnError(confirmedError)) return { ok: false, error: MIGRATION_036_MESSAGE }
  if (confirmedError) {
    logWriteError("No se pudieron leer los confirmados de un americano", confirmedError)
    return WRITE_FAILED
  }
  const others = confirmed.map((c) => [c.player_id, c.player_2_id].filter((id) => typeof id === "string"))
  const repeated = others.some((ids) => ids.length === playerIds.length && playerIds.every((id) => ids.includes(id)))
  if (!repeated && others.some((ids) => ids.some((id) => playerIds.includes(id))))
    return { ok: false, error: "Uno de los jugadores ya está confirmado con otra pareja en esta categoría." }

  const update: EntryUpdate = { status: "confirmed", player_id: input.playerId, player_2_id: player2Id, updated_at: now() }
  const { data: saved, error: saveError } = await entriesTable(supabase)
    .update(update)
    .eq("id", input.entryId)
    .eq("status", "pending")
    .select("id")
  if (isMissingColumnError(saveError)) return { ok: false, error: MIGRATION_036_MESSAGE }
  if (saveError?.code === "23503")
    return { ok: false, error: "No se encontró la ficha de un jugador. Actualizá la página y probá de nuevo." }
  if (saveError) {
    logWriteError("No se confirmó una inscripción a un americano", saveError)
    return WRITE_FAILED
  }
  if (saved.length === 0) return { ok: false, error: ALREADY_RESOLVED }
  return repeated
    ? { ok: true, notice: "Ya había una inscripción confirmada con las mismas fichas: en los resultados figura una sola vez." }
    : { ok: true }
}

/**
 * Vuelve a pendiente una inscripción confirmada a un americano: borra sus fichas, para elegirlas
 * de nuevo, en una sola escritura (A2). No toca el contacto, "pagó" ni los resultados: si la ficha
 * ya tenía uno en esa categoría, lo avisa. Una mensual no: ahí confirmar crea un inscripto.
 */
export async function reopenAmericanoRegistrationEntry(entryId: string): Promise<RegistrationWriteResult> {
  const supabase = createAdminClient()
  const { data, error } = await entriesTable(supabase)
    .select("id, status, americano_category_id, player_id, player_2_id, circuito_americano_categories(circuito_americanos(status))")
    .eq("id", entryId)
    .maybeSingle()
  if (isMissingColumnError(error)) return { ok: false, error: MIGRATION_036_MESSAGE }
  if (error) {
    logWriteError("No se pudo leer una inscripción a un americano", error)
    return WRITE_FAILED
  }
  if (!data) return { ok: false, error: "No se encontró la inscripción." }
  const entry = data as unknown as {
    status: RegistrationStatus
    americano_category_id: string | null
    player_id: string | null
    player_2_id: string | null
    circuito_americano_categories: { circuito_americanos: { status: "upcoming" | "finished" } | null } | null
  }
  const categoryId = entry.americano_category_id
  const americano = entry.circuito_americano_categories?.circuito_americanos
  if (!categoryId || !americano)
    return { ok: false, error: "Esta inscripción es de un torneo mensual: ya creó un inscripto y no se puede volver a pendiente." }
  if (entry.status !== "confirmed") return { ok: false, error: ALREADY_RESOLVED }
  if (americano.status === "finished")
    return { ok: false, error: "Este americano ya está publicado: volvé atrás la publicación para deshacer una confirmación." }

  const playerIds = [entry.player_id, entry.player_2_id].filter((id) => typeof id === "string")
  const { data: results, error: resultsError } = await supabase
    .from("circuito_americano_results")
    .select("id")
    .eq("category_id", categoryId)
    .in("player_id", playerIds)
  if (resultsError) {
    logWriteError("No se pudieron leer los resultados de un americano", resultsError)
    return WRITE_FAILED
  }

  const update: EntryUpdate = { status: "pending", player_id: null, player_2_id: null, updated_at: now() }
  const { data: saved, error: saveError } = await entriesTable(supabase)
    .update(update)
    .eq("id", entryId)
    .eq("status", "confirmed")
    .select("id")
  if (isMissingColumnError(saveError)) return { ok: false, error: MIGRATION_036_MESSAGE }
  if (saveError) {
    logWriteError("No se volvió a pendiente una inscripción a un americano", saveError)
    return WRITE_FAILED
  }
  if (saved.length === 0) return { ok: false, error: ALREADY_RESOLVED }
  return results.length > 0
    ? { ok: true, notice: "Ya tenía un resultado en esta categoría y sigue cargado: corregilo en Resultados." }
    : { ok: true }
}

const reasonOf = (e: unknown) => (e instanceof Error ? e.message : "No se pudo inscribir.")

async function releaseEntry(supabase: AdminClient, entryId: string, cause: unknown): Promise<RegistrationWriteResult> {
  const released = await changeStatus(supabase, entryId, "confirmed", "pending").catch(() => false)
  if (released && cause instanceof SeedTieError) return { ok: false, error: cause.message, ties: cause.ties }
  if (released && cause instanceof LostScheduleError) return { ok: false, error: cause.message, lostSchedule: cause.matches }
  return {
    ok: false,
    error: released
      ? reasonOf(cause)
      : `${reasonOf(cause)} La inscripción quedó como confirmada sin estar entre los inscriptos: cargala a mano en la categoría.`,
  }
}

/** Rechaza una inscripción pendiente. No borra nada. */
export async function rejectCircuitoRegistrationEntry(entryId: string): Promise<RegistrationWriteResult> {
  const supabase = createAdminClient()
  if (await changeStatus(supabase, entryId, "pending", "rejected")) return { ok: true }
  return { ok: false, error: ALREADY_RESOLVED }
}

/** Marca o desmarca "pagó". No es público ni condiciona nada. */
export async function setCircuitoRegistrationPaid(entryId: string, paid: boolean): Promise<RegistrationWriteResult> {
  const { data, error } = await entriesTable(createAdminClient())
    .update({ paid, updated_at: now() } satisfies EntryUpdate)
    .eq("id", entryId)
    .select("id")
  if (error) {
    logWriteError("No se guardó el pago de una inscripción del Circuito", error)
    return WRITE_FAILED
  }
  return (data ?? []).length > 0 ? { ok: true } : { ok: false, error: "No se encontró la inscripción." }
}
