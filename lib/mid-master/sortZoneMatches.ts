import type { MmMatch } from "./types"

// UX-02: el fixture de una zona se ordena por fecha en la vista (en la base
// viene por match_order, que mezcla jugados y pendientes: "24/11, 25/11, 3/12,
// 30/11, 27/11, 1/12"). Primero lo que falta jugar, de lo más próximo a lo más
// lejano y los que no tienen fecha al final; después lo jugado, también por
// fecha. Así "¿cuándo juego?" se responde en la primera fila. A igual fecha y
// hora se conserva el orden original (el sort de JS es estable).
const PLAYED: ReadonlySet<MmMatch["status"]> = new Set(["played", "walkover"])

// "AAAA-MM-DD HH:MM" ordena bien como texto; sin fecha va al final del grupo.
function whenKey(match: MmMatch): string {
  return match.scheduledDate ? `${match.scheduledDate} ${match.scheduledTime ?? "99:99"}` : "9999-99-99"
}

export function sortZoneMatches(matches: ReadonlyArray<MmMatch>): MmMatch[] {
  return [...matches].sort((a, b) => {
    const playedA = PLAYED.has(a.status) ? 1 : 0
    const playedB = PLAYED.has(b.status) ? 1 : 0
    if (playedA !== playedB) return playedA - playedB
    const keyA = whenKey(a)
    const keyB = whenKey(b)
    return keyA < keyB ? -1 : keyA > keyB ? 1 : 0
  })
}
