"use server"

// Panel de inscripciones del Circuito mensual y de los americanos. Ninguna acción registra ni devuelve
// datos de quien se anotó: solo mensajes y códigos de error.

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { isRequestFromAdmin } from "@/lib/auth/requireAdmin"
import { usesRules2027 } from "@/lib/circuito/season"
import { seedChoicesSchema } from "@/lib/circuito/seedChoiceSchema"
import { setRegistrationClosesOn, setRegistrationOpen } from "@/lib/data/circuito/editions"
import { setRaceExclusion } from "@/lib/data/circuito/raceExclusions"
import {
  confirmAmericanoRegistrationEntry,
  confirmCircuitoRegistrationEntry,
  rejectCircuitoRegistrationEntry,
  reopenAmericanoRegistrationEntry,
  setCircuitoRegistrationPaid,
  type RegistrationWriteResult,
} from "@/lib/data/circuito/registrations"
import { revalidateAmericanos, revalidateCategory, revalidateRegistration } from "@/lib/data/circuito/revalidate"
import { isDateOnly } from "@/lib/dates/dateOnly"

type ActionResult = { ok: true } | { ok: false; error: string }

const UNAUTHORIZED = { ok: false as const, error: "No autorizado." }
const INVALID = { ok: false as const, error: "Los datos no son válidos. Actualizá la página y probá de nuevo." }

const uuid = z.string().uuid()
const slug = z.string().regex(/^[^/]{1,100}$/) // solo para saber qué páginas rearmar

// Un error inesperado se informa sin su detalle, que puede traer datos de la fila.
async function guarded<T extends { ok: boolean }>(what: string, run: () => Promise<T>) {
  try {
    return await run()
  } catch {
    console.error(`${what}: error inesperado`)
    return { ok: false as const, error: "No se pudo guardar el cambio. Probá de nuevo." }
  }
}

export async function setRegistrationOpenAction(editionId: string, editionSlug: string, open: boolean): Promise<ActionResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  const input = z.object({ editionId: uuid, editionSlug: slug, open: z.boolean() }).safeParse({ editionId, editionSlug, open })
  if (!input.success) return INVALID
  const result = await guarded("Inscripción de una edición", () => setRegistrationOpen(input.data.editionId, input.data.open))
  if (result.ok) revalidateRegistration(input.data.editionSlug)
  return result
}

export async function setRegistrationClosesOnAction(
  editionId: string,
  editionSlug: string,
  date: string | null,
): Promise<ActionResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  const input = z.object({ editionId: uuid, editionSlug: slug }).safeParse({ editionId, editionSlug })
  if (!input.success) return INVALID
  if (date !== null && (typeof date !== "string" || !isDateOnly(date))) return { ok: false, error: "Elegí una fecha válida." }
  const result = await guarded("Fecha de cierre de una edición", () => setRegistrationClosesOn(input.data.editionId, date))
  if (result.ok) revalidateRegistration(input.data.editionSlug)
  return result
}

const confirmSchema = z.object({
  editionSlug: slug,
  entries: z
    .array(
      z.object({
        entryId: uuid,
        categorySlug: slug,
        playerId: uuid,
        player2Id: uuid.nullable(),
        seedChoices: seedChoicesSchema.optional(), // al reintentar después de un empate
        confirmedLoss: z.boolean().optional(), // ya se avisó que se borran días y horas
      }),
    )
    .min(1)
    .max(100),
})

export type ConfirmEntriesInput = z.infer<typeof confirmSchema>
export type EntryResult = RegistrationWriteResult & { entryId: string }

/**
 * Confirma una categoría o todas las de un envío (I7). Van de a una y cada una con
 * su resultado: si una falla, las demás se confirman igual. La que encuentra un empate
 * en el Ranking sigue pendiente y devuelve `ties` para que el panel pregunte (S2), igual
 * que la que borraría partidos ya programados (`lostSchedule`).
 */
export async function confirmRegistrationEntriesAction(
  input: ConfirmEntriesInput,
): Promise<{ ok: true; results: EntryResult[] } | { ok: false; error: string }> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  const parsed = confirmSchema.safeParse(input)
  if (!parsed.success) return INVALID
  const { editionSlug, entries } = parsed.data

  const results: EntryResult[] = []
  for (const { entryId, categorySlug, playerId, player2Id, seedChoices, confirmedLoss } of entries) {
    const result = await guarded("Confirmar una inscripción", () =>
      confirmCircuitoRegistrationEntry({ entryId, playerId, player2Id, seedChoices, confirmedLoss }),
    )
    results.push({ ...result, entryId })
    // También si falló: puede haber cambiado el cuadro.
    revalidateCategory(editionSlug, categorySlug)
  }
  revalidatePath(`/panel-circuito/mensual/${editionSlug}`)
  return { ok: true, results }
}

export async function rejectRegistrationEntryAction(entryId: string, editionSlug: string): Promise<RegistrationWriteResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  const input = z.object({ entryId: uuid, editionSlug: slug }).safeParse({ entryId, editionSlug })
  if (!input.success) return INVALID
  const result = await guarded("Rechazar una inscripción", () => rejectCircuitoRegistrationEntry(input.data.entryId))
  revalidatePath(`/panel-circuito/mensual/${input.data.editionSlug}`)
  return result
}

export async function setRegistrationPaidAction(
  entryId: string,
  editionSlug: string,
  paid: boolean,
): Promise<RegistrationWriteResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  const input = z.object({ entryId: uuid, editionSlug: slug, paid: z.boolean() }).safeParse({ entryId, editionSlug, paid })
  if (!input.success) return INVALID
  const result = await guarded("Marcar un pago", () => setCircuitoRegistrationPaid(input.data.entryId, input.data.paid))
  if (result.ok) revalidatePath(`/panel-circuito/mensual/${input.data.editionSlug}`)
  return result
}

// ── Americanos ───────────────────────────────────────────────────────────────
// Confirmar no crea inscriptos ni toca un cuadro: solo cambia la página del panel.

const americanoPanel = (id: string) => `/panel-circuito/americanos/${id}`

const confirmAmericanoSchema = z.object({
  americanoId: uuid,
  entries: z.array(z.object({ entryId: uuid, playerId: uuid, player2Id: uuid.nullable() })).min(1).max(100),
})

/** Confirma una categoría o todas las de un envío, cada una con su resultado (I7). */
export async function confirmAmericanoEntriesAction(
  input: z.infer<typeof confirmAmericanoSchema>,
): Promise<{ ok: true; results: EntryResult[] } | { ok: false; error: string }> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  const parsed = confirmAmericanoSchema.safeParse(input)
  if (!parsed.success) return INVALID
  const results: EntryResult[] = []
  for (const entry of parsed.data.entries) {
    const result = await guarded("Confirmar una inscripción a un americano", () => confirmAmericanoRegistrationEntry(entry))
    results.push({ ...result, entryId: entry.entryId })
  }
  revalidatePath(americanoPanel(parsed.data.americanoId))
  return { ok: true, results }
}

export async function rejectAmericanoEntryAction(entryId: string, americanoId: string): Promise<RegistrationWriteResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  const input = z.object({ entryId: uuid, americanoId: uuid }).safeParse({ entryId, americanoId })
  if (!input.success) return INVALID
  const result = await guarded("Rechazar una inscripción", () => rejectCircuitoRegistrationEntry(input.data.entryId))
  revalidatePath(americanoPanel(input.data.americanoId))
  return result
}

/** Deshace una confirmación: vuelve a pendiente y se eligen de nuevo las fichas. */
export async function reopenAmericanoEntryAction(entryId: string): Promise<RegistrationWriteResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  const input = uuid.safeParse(entryId)
  if (!input.success) return INVALID
  const result = await guarded("Deshacer una confirmación", () => reopenAmericanoRegistrationEntry(input.data))
  revalidateAmericanos()
  return result
}

export async function setAmericanoEntryPaidAction(
  entryId: string,
  americanoId: string,
  paid: boolean,
): Promise<RegistrationWriteResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  const input = z.object({ entryId: uuid, americanoId: uuid, paid: z.boolean() }).safeParse({ entryId, americanoId, paid })
  if (!input.success) return INVALID
  const result = await guarded("Marcar un pago", () => setCircuitoRegistrationPaid(input.data.entryId, input.data.paid))
  if (result.ok) revalidatePath(americanoPanel(input.data.americanoId))
  return result
}

// ── Carrera ──────────────────────────────────────────────────────────────────

const raceSchema = z.object({
  playerId: uuid,
  raceSlug: z.string().regex(/^[a-z0-9-]{1,100}$/), // el de la categoría en el Ranking
  year: z.number().int().max(2100).refine(usesRules2027),
  excluded: z.boolean(),
  editionSlug: slug,
  categorySlug: slug,
})

/** Saca a un jugador de la Carrera de una categoría, o lo devuelve (I12). No toca los puntos. */
export async function setRaceExclusionAction(input: z.infer<typeof raceSchema>): Promise<ActionResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  const parsed = raceSchema.safeParse(input)
  if (!parsed.success) return INVALID
  const { playerId, raceSlug, year, excluded, editionSlug, categorySlug } = parsed.data
  const result = await guarded("Cambiar la Carrera", () => setRaceExclusion({ playerId, categorySlug: raceSlug, year, excluded }))
  if (result.ok) revalidateCategory(editionSlug, categorySlug)
  return result
}
