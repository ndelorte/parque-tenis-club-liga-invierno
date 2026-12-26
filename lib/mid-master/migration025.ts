// La migración 025 agrega mid_master_matches.is_walkover. Mientras no esté
// corrida en Supabase, guardar un WO tiene que fallar con un mensaje claro y
// todo lo demás seguir andando.

export const MIGRATION_025_MESSAGE = "Falta correr la migración 025 en Supabase antes de guardar un WO."
