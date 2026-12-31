// Inscripción online del Circuito (migración 029). Las dos tablas son privadas
// (guardan el número de contacto): se leen y escriben solo con la service role.
// Lo que devuelve getCircuitoRegistrations es para el panel; una página pública
// nunca puede usarlo.

import { SeedTieError, type SeedChoice, type SeedTie } from "@/lib/circuito/drawSeeding"
import { LostScheduleError } from "@/lib/circuito/matchSchedule"
import { issuesByField } from "@/lib/circuito/registration/form"
import {
  REGISTRATION_CHECK_FIELDS,
  REGISTRATION_CLOSED,
  REGISTRATION_NOT_SENT,
} from "@/lib/circuito/registration/messages"
import { buildCircuitoRegistrationSchema } from "@/lib/circuito/registration/schema"
import type { RegistrationStatus } from "@/lib/circuito/registration/types"
import { acceptsRegistration } from "@/lib/circuito/registrationOpen"
import { fetchAllRows } from "@/lib/data/fetchAll"
import { isMissingColumnError } from "@/lib/playoffs/migration021"
import { isMissingTableError } from "@/lib/playoffs/migration022"
import { createAdminClient } from "@/lib/supabase/admin"
import type { Database } from "@/lib/supabase/types"
import { getCircuitoCategoriesForEdition } from "./categories"
import { getEditionForRegistration } from "./editions"
import { addCircuitoParticipant } from "./participants"

export type CreateRegistrationResult =
  | { ok: true }
  | { ok: false; error: string; fieldErrors?: Record<string, string> }

/**
 * Alta de una inscripción pendiente. Revalida todo contra la base: que la edición
 * tenga la inscripción abierta, que las categorías sean suyas y los datos. El
 * estado y la marca de "pagó" no se pueden mandar: los pone la base.
 *
 * Es para la action pública del formulario, que suma el freno de envíos (X3).
 */
export async function createCircuitoRegistration(editionSlug: string, input: unknown): Promise<CreateRegistrationResult> {
  let edition: Awaited<ReturnType<typeof getEditionForRegistration>>
  try {
    edition = await getEditionForRegistration(editionSlug)
  } catch {
    console.error("No se guardó una inscripción del Circuito: no se pudo leer la edición")
    return { ok: false, error: REGISTRATION_NOT_SENT }
  }
  if (!edition || !acceptsRegistration(edition)) return { ok: false, error: REGISTRATION_CLOSED }

  const categories = await getCircuitoCategoriesForEdition(edition.id)
  if (categories.length === 0) return { ok: false, error: REGISTRATION_NOT_SENT }

  const parsed = buildCircuitoRegistrationSchema(categories).safeParse(input)
  if (!parsed.success) {
    return { ok: false, error: REGISTRATION_CHECK_FIELDS, fieldErrors: issuesByField(parsed.error.issues) }
  }
  const { playerName, contactPhone, entries } = parsed.data

  const supabase = createAdminClient()
  const { data: registration, error } = await supabase
    .from("circuito_registrations")
    .insert({ edition_id: edition.id, player_name: playerName, contact_phone: contactPhone })
    .select("id")
    .single()
  if (error || !registration) return notSent(error)

  const { error: entriesError } = await supabase.from("circuito_registration_categories").insert(
    entries.map((entry) => ({
      registration_id: registration.id,
      category_id: entry.categoryId,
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

interface RegistrationRow {
  id: string
  player_name: string
  contact_phone: string
  created_at: string
  circuito_registration_categories: {
    id: string
    category_id: string
    partner_name: string | null
    status: RegistrationStatus
    paid: boolean
    participant_id?: string | null
  }[]
}

/**
 * Inscripciones de una edición, de la más vieja a la más nueva. PRIVADO: incluye
 * el número de contacto. Sin la migración 029 devuelve vacío; otro error se lanza,
 * para que el panel no muestre "sin inscripciones" cuando no las pudo leer.
 */
export async function getCircuitoRegistrations(editionId: string): Promise<CircuitoRegistration[]> {
  const supabase = createAdminClient()
  const { data, error } = await fetchAllRows<RegistrationRow>((from, to) =>
    supabase
      .from("circuito_registrations")
      // Con `*`, participant_id llega solo si se corrió la migración 031.
      .select("id, player_name, contact_phone, created_at, circuito_registration_categories(*)")
      .eq("edition_id", editionId)
      .order("created_at")
      .order("id")
      .range(from, to),
  )
  if (isMissingTableError(error)) return []
  if (error || !data) throw new Error("No se pudieron leer las inscripciones.")
  return data.map((row) => ({
    id: row.id,
    playerName: row.player_name,
    contactPhone: row.contact_phone,
    createdAt: row.created_at,
    entries: row.circuito_registration_categories.map((entry) => ({
      id: entry.id,
      categoryId: entry.category_id,
      partnerName: entry.partner_name,
      status: entry.status,
      paid: entry.paid,
      participantId: entry.participant_id,
    })),
  }))
}

// ── Confirmar, rechazar y "pagó" ─────────────────────────────────────────────
// Cada fila es una categoría de un envío: se resuelven por separado (I7).

// `ties`: no se confirmó porque hay que elegir quién va antes en el sorteo (S2).
export type RegistrationWriteResult = { ok: true; notice?: string } | { ok: false; error: string; ties?: SeedTie[]; lostSchedule?: string[] }

const WRITE_FAILED: RegistrationWriteResult = { ok: false, error: "No se pudo guardar el cambio. Probá de nuevo." }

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
    return { ok: false, error: "Esta inscripción ya se había resuelto. Actualizá la página para ver cómo quedó." }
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
  return { ok: false, error: "Esta inscripción ya se había resuelto. Actualizá la página para ver cómo quedó." }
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
