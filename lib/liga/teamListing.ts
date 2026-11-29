// Presentación de listados de equipos y planteles de la Liga (sin datos ni UI).

// "Damas A" y "Damas B" pertenecen a la rama "Damas": se agrupan para mostrarlas
// juntas. Una categoría sin letra final queda sola en su propia rama.
export function branchOf(categoryName: string): string {
  const match = categoryName.trim().match(/^(.*\S)\s+[A-Za-z]$/)
  return match ? match[1] : categoryName.trim()
}

export function groupByBranch<T extends { categoryName: string }>(groups: T[]): { branch: string; groups: T[] }[] {
  const out: { branch: string; groups: T[] }[] = []
  for (const group of groups) {
    const branch = branchOf(group.categoryName)
    const existing = out.find((b) => b.branch === branch)
    if (existing) existing.groups.push(group)
    else out.push({ branch, groups: [group] })
  }
  return out
}

// Iniciales para el círculo junto a cada nombre: primera letra de la primera y
// de la última palabra ("Rojas Perassi Lucía" → "RL"); una sola palabra, una letra.
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return ""
  const first = words[0][0] ?? ""
  const last = words.length > 1 ? (words[words.length - 1][0] ?? "") : ""
  return (first + last).toLocaleUpperCase("es")
}

// El capitán va primero y aparte; el resto, en orden alfabético.
export function splitRoster(roster: string[], captain: string): { captain: string | null; players: string[] } {
  // "—" es el relleno de un capitán (o jugador) sin nombre: no se destaca.
  const index = captain.trim() === "" || captain === "—" ? -1 : roster.indexOf(captain)
  const players = roster.filter((_, i) => i !== index).sort((a, b) => a.localeCompare(b, "es"))
  return { captain: index >= 0 ? roster[index] : null, players }
}
