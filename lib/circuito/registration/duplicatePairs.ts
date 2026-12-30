// Posible pareja anotada dos veces: en dobles alcanza con que se anote uno, pero
// a veces se anotan los dos (D45). Solo marca, para que el admin decida: nunca
// rechaza ni une nada. Los nombres son texto libre, así que puede marcar de más
// (dos personas con nombres parecidos) o no reconocer un apodo.

import { compareNames, nameTokens, tokensClose } from "@/lib/players/similarNames"
import type { RegistrationStatus } from "./types"

export interface PairEntry {
  id: string
  categoryId: string
  status: RegistrationStatus
  playerName: string
  partnerName: string | null // null en single
}

const sameName = (a: string, b: string) => compareNames(a, b) !== null

// Al compañero se lo suele anotar solo con el apellido o el nombre. compareNames
// no acepta una palabra suelta; acá alcanza si el otro de la pareja coincide.
function matchesLoneWord(a: string, b: string): boolean {
  const [short, long] = [nameTokens(a), nameTokens(b)].sort((x, y) => x.length - y.length)
  return short.length === 1 && short[0].length > 1 && long.some((word) => word.length > 1 && tokensClose(short[0], word))
}

const maybeSameName = (a: string, b: string) => sameName(a, b) || matchesLoneWord(a, b)

function samePair([a1, a2]: [string, string], [b1, b2]: [string, string]): boolean {
  const matches = (x1: string, y1: string, x2: string, y2: string) =>
    (sameName(x1, y1) && maybeSameName(x2, y2)) || (maybeSameName(x1, y1) && sameName(x2, y2))
  return matches(a1, b1, a2, b2) || matches(a1, b2, a2, b1)
}

/**
 * Por cada inscripción de dobles, las otras de la misma categoría que parecen ser
 * la misma pareja, en cualquier orden. Las rechazadas no cuentan.
 */
export function findDuplicatePairs(entries: readonly PairEntry[]): Map<string, string[]> {
  const pairs = entries.flatMap(({ id, categoryId, status, playerName, partnerName }) =>
    partnerName && status !== "rejected" ? [{ id, categoryId, names: [playerName, partnerName] as [string, string] }] : [],
  )
  const duplicates = new Map<string, string[]>()
  const add = (id: string, other: string) => duplicates.set(id, [...(duplicates.get(id) ?? []), other])
  pairs.forEach((a, i) => {
    for (const b of pairs.slice(i + 1)) {
      if (a.categoryId !== b.categoryId || !samePair(a.names, b.names)) continue
      add(a.id, b.id)
      add(b.id, a.id)
    }
  })
  return duplicates
}
