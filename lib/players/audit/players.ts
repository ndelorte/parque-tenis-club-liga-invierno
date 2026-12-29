import { clusterDuplicates, nameKey } from "../similarNames"
import { compareAuditNames } from "./suggest"
import type { PlayerRow } from "./types"

// Los "seguros" (mismas palabras) se arman primero y aparte: si no, un parecido
// los absorbe en un grupo "a revisar" y dejan de contarse. Los parecidos se
// buscan después entre un nombre de cada uno.
export function auditPlayers(players: PlayerRow[]) {
  const byKey = new Map<string, PlayerRow[]>()
  for (const p of players) {
    const key = nameKey(p.display_name)
    if (key) byKey.set(key, [...(byKey.get(key) ?? []), p])
  }
  const sameName = [...byKey.values()]
  const similar = clusterDuplicates(
    sameName.map((fichas) => ({ id: fichas[0].id, displayName: fichas[0].display_name, fichas })),
    compareAuditNames,
  ).map((c) => c.players.map((p) => p.fichas))

  const names = (fichas: PlayerRow[]) => fichas.map((p) => (p.active ? p.display_name : `${p.display_name} (inactivo)`))
  const activeCount = (fichas: PlayerRow[]) => fichas.filter((p) => p.active).length
  // Con menos de dos fichas activas el grupo ya está resuelto (unificar
  // desactiva la ficha sobrante): se cuentan aparte. En los parecidos se miran
  // nombres con alguna ficha activa: las de mismo nombre ya son "seguros".
  const repeated = sameName.filter((fichas) => fichas.length > 1)
  const isPending = (group: PlayerRow[][]) => group.filter((fichas) => activeCount(fichas) > 0).length > 1

  const sure = repeated.filter((fichas) => activeCount(fichas) > 1).map(names)
  const review = similar.filter(isPending).map((group) => names(group.flat()))
  // Las que ya salen dentro de un grupo de parecidos no se repiten.
  const inSimilar = new Set(similar.flat())
  const resolved = [
    ...repeated.filter((fichas) => activeCount(fichas) <= 1 && !inSimilar.has(fichas)),
    ...similar.filter((group) => !isPending(group)).map((group) => group.flat()),
  ].map(names)

  const active = players.filter((p) => p.active).length
  return {
    total: players.length,
    active,
    inactive: players.length - active,
    sure,
    review,
    resolved,
  }
}
