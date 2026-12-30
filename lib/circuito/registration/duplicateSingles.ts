// Posible persona anotada dos veces en la misma categoría de single (I4). Como en
// las parejas (duplicatePairs.ts), solo marca para que el admin decida: nunca
// rechaza ni une nada. Compara el nombre escrito, así que puede marcar de más o no
// reconocer un apodo.

import { compareNames } from "@/lib/players/similarNames"
import type { PairEntry } from "./duplicatePairs"

/** Por cada inscripción de single, las otras de su categoría con un nombre igual o parecido. Las rechazadas no cuentan. */
export function findDuplicateSingles(entries: readonly PairEntry[]): Map<string, string[]> {
  const singles = entries.filter((e) => e.partnerName === null && e.status !== "rejected")
  const duplicates = new Map<string, string[]>()
  const add = (id: string, other: string) => duplicates.set(id, [...(duplicates.get(id) ?? []), other])
  singles.forEach((a, i) => {
    for (const b of singles.slice(i + 1)) {
      if (a.categoryId !== b.categoryId || compareNames(a.playerName, b.playerName) === null) continue
      add(a.id, b.id)
      add(b.id, a.id)
    }
  })
  return duplicates
}
