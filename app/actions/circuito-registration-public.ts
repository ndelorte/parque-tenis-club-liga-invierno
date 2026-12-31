"use server"

// Server action PÚBLICA: la usa el formulario de inscripción del Circuito, de torneos
// mensuales y de americanos, sin sesión: no puede tener guardia admin (excepción en
// app/actions/__tests__/admin-guard.test.ts). En su lugar: campo trampa, límite de
// envíos por origen y, en createCircuitoRegistration, validación completa contra la
// base. Nunca devuelve ni registra los datos enviados.

import { headers } from "next/headers"
import { REGISTRATION_NOT_SENT } from "@/lib/circuito/registration/messages"
import { clientAddress, originHash } from "@/lib/circuito/registration/origin"
import type { RegistrationTarget } from "@/lib/circuito/registration/types"
import { createCircuitoRegistration, type CreateRegistrationResult } from "@/lib/data/circuito/registrations"
import { allowSubmission } from "@/lib/data/circuito/submissionLimit"

export async function submitCircuitoRegistration(
  target: RegistrationTarget,
  input: unknown,
): Promise<CreateRegistrationResult> {
  const { type, slug } = (target ?? {}) as Partial<RegistrationTarget>
  if ((type !== "monthly" && type !== "americano") || typeof slug !== "string" || slug.length > 100)
    return { ok: false, error: REGISTRATION_NOT_SENT }

  // Campo trampa: a un bot le contestamos "ok" sin guardar nada.
  const trap = (input as { website?: unknown } | null | undefined)?.website
  if (trap !== undefined && trap !== "") return { ok: true }

  try {
    const origin = originHash(clientAddress(await headers()), process.env.SUPABASE_SERVICE_ROLE_KEY ?? "")
    if (!(await allowSubmission("circuito-inscripcion", origin))) return { ok: false, error: REGISTRATION_NOT_SENT }
    return await createCircuitoRegistration({ type, slug }, input)
  } catch {
    // Sin el detalle: puede traer lo que se escribió en el formulario.
    console.error("No se pudo procesar una inscripción del Circuito")
    return { ok: false, error: REGISTRATION_NOT_SENT }
  }
}
