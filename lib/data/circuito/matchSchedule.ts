import type { SupabaseClient } from "@supabase/supabase-js"
import { scheduleColumns } from "@/lib/circuito/matchSchedule"
import type { MatchScheduleInput } from "@/lib/circuito/matchScheduleSchema"
import { MIGRATION_034_MESSAGE } from "@/lib/circuito/pendingMigrations"
import { isMissingColumnError } from "@/lib/playoffs/migration021"
import { createAdminClient } from "@/lib/supabase/admin"
import { getVenues } from "./venues"

// Día, hora y sede de los partidos (H2). Escribe solo esas columnas y el estado: no toca
// participantes, resultados, puntos ni el cuadro.

const TABLES = {
  monthly: { table: "circuito_matches", winner: "winner_id" },
  master: { table: "mid_master_matches", winner: "winner_participant_id" },
} as const

const PARALLEL = 8

async function saveOne(db: SupabaseClient, tournament: keyof typeof TABLES, input: MatchScheduleInput): Promise<boolean> {
  const { table, winner } = TABLES[tournament]
  const { venue_id, ...dayAndTime } = scheduleColumns(input)
  const write = (values: Record<string, unknown>) => db.from(table).update(values).eq("id", input.matchId).select("id")

  let { data, error } = await write({ ...dayAndTime, venue_id })
  // Sin la migración 034 se guardan el día y la hora (la única sede posible es la de siempre).
  if (isMissingColumnError(error) && venue_id === null) ({ data, error } = await write(dayAndTime))
  if (error || !data?.length) return false

  // El estado sigue al día solo si no se jugó. Va aparte y con la condición en la misma
  // escritura: un resultado que otro cargó recién no vuelve a quedar pendiente.
  const { error: statusError } = await db
    .from(table)
    .update({ status: input.date ? "scheduled" : "pending" })
    .eq("id", input.matchId)
    .is(winner, null)
    .is("score", null)
    .in("status", ["pending", "scheduled"])
  return !statusError
}

/** Guarda varios partidos. Si alguno falla, los demás quedan guardados y se dice cuántos faltan. */
export async function saveMatchSchedules(
  tournament: keyof typeof TABLES,
  inputs: readonly MatchScheduleInput[],
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { venues, migrationMessage } = await getVenues()
  if (inputs.some((input) => !venues.some((v) => v.id === input.venueId))) {
    return { ok: false, error: migrationMessage ? MIGRATION_034_MESSAGE : "Esa sede no está en la lista. Actualizá la página y probá de nuevo." }
  }
  const db = createAdminClient() as SupabaseClient
  let failed = 0
  for (let i = 0; i < inputs.length; i += PARALLEL) {
    const results = await Promise.all(inputs.slice(i, i + PARALLEL).map((input) => saveOne(db, tournament, input).catch(() => false)))
    failed += results.filter((saved) => !saved).length
  }
  if (failed === 0) return { ok: true }
  if (inputs.length === 1) return { ok: false, error: "No se pudo guardar. Actualizá la página y probá de nuevo." }
  return {
    ok: false,
    error: `Se guardaron ${inputs.length - failed} de ${inputs.length} partidos. Los que faltan siguen marcados sin guardar: probá de nuevo.`,
  }
}
