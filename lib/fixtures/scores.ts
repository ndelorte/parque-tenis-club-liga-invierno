import { pick, type Random } from "./random"

const SETS = ["6-0", "6-1", "6-2", "6-3", "6-4", "7-5", "7-6"] as const

const flip = (set: string) => set.split("-").reverse().join("-")

// Marcador visto desde A, como se guarda en la base. El tercer set es 7-6 fijo
// (súper tie-break), salvo en la final, que se juega completo
// (reglas-circuito-del-parque.md, "Formato de partido").
export function randomScore(random: Random, winnerIsA: boolean, isFinal: boolean): string {
  const sets: string[] = [pick(random, SETS), pick(random, SETS)]
  if (random() < 0.35) {
    sets[random() < 0.5 ? 0 : 1] = flip(pick(random, SETS))
    sets.push(isFinal ? pick(random, SETS) : "7-6")
  }
  return (winnerIsA ? sets : sets.map(flip)).join(" ")
}

export const walkoverScore = (winnerIsA: boolean) => (winnerIsA ? "6-0 6-0" : "0-6 0-6")
