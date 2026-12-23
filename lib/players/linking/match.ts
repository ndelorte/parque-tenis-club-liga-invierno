// Emparejado de un nombre escrito a mano contra las fichas activas de `players`.
// Solo "mismo nombre" (mismas palabras, sin importar orden, tildes ni
// mayúsculas) y con un único candidato se vincula solo; el resto lo decide el dueño.

import { compareNames, nameKey, type NamedPlayer } from "../similarNames"

export type NameResolution =
  | { kind: "same"; player: NamedPlayer }
  | { kind: "similar"; player: NamedPlayer }
  | { kind: "multiple"; players: NamedPlayer[] }
  | { kind: "none" }

export function resolveName(name: string, players: readonly NamedPlayer[]): NameResolution {
  const key = nameKey(name)
  if (!key) return { kind: "none" }
  const same = players.filter((p) => nameKey(p.displayName) === key)
  if (same.length === 1) return { kind: "same", player: same[0] }
  if (same.length > 1) return { kind: "multiple", players: same }
  const similar = players.filter((p) => compareNames(name, p.displayName) === "similar")
  if (similar.length === 1) return { kind: "similar", player: similar[0] }
  if (similar.length > 1) return { kind: "multiple", players: similar }
  return { kind: "none" }
}

// "bye" y "A confirmar" ocupan un lugar pero no son una persona.
export function isPlaceholderName(name: string): boolean {
  const key = nameKey(name)
  return key === "" || key === "bye" || key === nameKey("A confirmar")
}

export function describeCandidates(players: readonly NamedPlayer[]): string {
  return players.map((p) => `${p.displayName} [${p.id}]`).join("; ")
}
