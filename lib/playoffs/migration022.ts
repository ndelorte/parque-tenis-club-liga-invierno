// La migración 022 crea playoff_slot_schedules (horario del cruce de la fase
// final). Mientras no esté corrida en Supabase, la action que la escribe tiene
// que fallar con un mensaje claro y las lecturas tienen que devolver vacío.

export const MIGRATION_022_MESSAGE = "Falta correr la migración 022 en Supabase antes de guardar el horario del cruce."

type DbErrorLike = { code?: string | null; message?: string | null } | null | undefined

// 42P01 = undefined_table (Postgres); PGRST205 = tabla que PostgREST no
// encuentra en el esquema.
export function isMissingTableError(error: DbErrorLike): boolean {
  return error?.code === "42P01" || error?.code === "PGRST205"
}
