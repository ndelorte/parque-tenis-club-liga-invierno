// Inscripción online del Circuito (migración 029). Las dos tablas son privadas
// (guardan el número de contacto): se leen y escriben solo con la service role.
// Lo que devuelve getCircuitoRegistrations es para el panel; una página pública
// nunca puede usarlo.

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
import { isMissingTableError } from "@/lib/playoffs/migration022"
import { createAdminClient } from "@/lib/supabase/admin"
import { getCircuitoCategoriesForEdition } from "./categories"
import { getEditionForRegistration } from "./editions"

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
      .select(
        "id, player_name, contact_phone, created_at, circuito_registration_categories(id, category_id, partner_name, status, paid)",
      )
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
    })),
  }))
}
