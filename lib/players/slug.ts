// Slug de la URL de un jugador. Mismas reglas que las funciones SQL
// public.slugify_player_name y public.next_player_slug
// (supabase/migrations/024_jugadores_identidad_estable.sql): si se cambia una,
// cambiar la otra. En la base, el slug lo asigna un trigger al dar el alta.

export function slugifyPlayerName(name: string): string {
  const slug = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
  return slug || "jugador"
}

// Primer slug libre: base, base-2, base-3...
export function nextAvailableSlug(base: string, taken: Iterable<string>): string {
  const used = new Set(taken)
  let slug = base
  for (let n = 2; used.has(slug); n++) slug = `${base}-${n}`
  return slug
}
