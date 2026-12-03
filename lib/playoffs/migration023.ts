// La migración 023 suma 'quarterfinal_7' al CHECK de categories.playoff_format.
// Mientras no esté corrida en Supabase, guardar ese formato falla con
// 23514 (check_violation): hay que devolver un mensaje claro y no el error
// crudo de Postgres.

export const MIGRATION_023_MESSAGE =
  "Falta correr la migración 023 en Supabase antes de elegir «Cuartos con 7 equipos»."
