// La migración 021 agrega categories.playoff_format / placement_mode y
// rounds.phase = 'placement'. Mientras no esté corrida en Supabase, las
// acciones que dependen de ella tienen que fallar con un mensaje claro y no
// con el error crudo de Postgres.

export const MIGRATION_021_MESSAGE = "Falta correr la migración 021 en Supabase antes de elegir el formato."

type DbErrorLike = { code?: string | null; message?: string | null } | null | undefined

// 42703 = undefined_column (Postgres); PGRST204 = columna que PostgREST no
// encuentra en el esquema.
export function isMissingColumnError(error: DbErrorLike): boolean {
  return error?.code === "42703" || error?.code === "PGRST204"
}

// 23514 = check_violation (rounds_phase_check sin la fase 'placement').
export function isCheckViolation(error: DbErrorLike): boolean {
  return error?.code === "23514"
}
