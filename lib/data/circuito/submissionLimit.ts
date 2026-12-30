// Freno de envíos de los formularios públicos del Circuito (X3), en la tabla
// public_form_submissions (migración 030). Guarda una huella del origen, sin la
// dirección IP ni ningún dato del formulario.

import { isMissingTableError } from "@/lib/playoffs/migration022"
import { createAdminClient } from "@/lib/supabase/admin"

// Holgado a propósito: varias personas pueden compartir la conexión del club o la
// del celular. Los números no están decididos (product/open-questions.md, OQ-85).
export const SUBMISSION_LIMIT = { max: 10, windowMinutes: 10 } as const

/**
 * Anota el envío y dice si entra en el límite. Primero anota y después cuenta: así
 * varios envíos a la vez no pasan todos. Los que no entran no se cuentan, para que
 * el origen se libere solo cuando pasa la ventana.
 *
 * Sin la migración 030, o si falla la base, deja pasar: el freno no puede impedir
 * una inscripción.
 */
export async function allowSubmission(form: string, originHash: string, now: Date = new Date()): Promise<boolean> {
  const supabase = createAdminClient()
  const since = new Date(now.getTime() - SUBMISSION_LIMIT.windowMinutes * 60_000).toISOString()

  const { data: own, error } = await supabase
    .from("public_form_submissions")
    .insert({ form, origin_hash: originHash, created_at: now.toISOString() })
    .select("id")
    .single()
  if (error || !own) return withoutLimit(error)

  const { count, error: countError } = await supabase
    .from("public_form_submissions")
    .select("id", { count: "exact", head: true })
    .eq("form", form)
    .eq("origin_hash", originHash)
    .gte("created_at", since)
  if (countError || count === null) return withoutLimit(countError)

  if (count > SUBMISSION_LIMIT.max) {
    await supabase.from("public_form_submissions").delete().eq("id", own.id)
    return false
  }
  // Lo que ya no cuenta no se guarda.
  await supabase.from("public_form_submissions").delete().lt("created_at", since)
  return true
}

function withoutLimit(error: { code?: string } | null): true {
  if (!isMissingTableError(error)) console.error("Falló el límite de envíos:", error?.code || "sin código")
  return true
}
