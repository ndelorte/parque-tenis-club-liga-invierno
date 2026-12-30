// Quiénes juegan las semifinales de un Master de 2027 cuando cambia una zona (S5).
//
// El organizador las asigna con un botón y puede poner a alguien a mano. Por eso un
// cambio en una zona corrige solo los lugares ocupados por quien pasaba y ya no pasa: lo
// puesto a mano no se toca. Si ese partido ya se jugó, su resultado se borra (y el de la
// final, si llegó a jugarla), y el panel lo avisa antes.

export interface KnockoutRow {
  id: string
  phase: string
  participant_1_id: string | null
  participant_2_id: string | null
  winner_participant_id: string | null
  score: string | null
}

export interface KnockoutUpdate {
  id: string
  participant_1_id: string | null
  participant_2_id: string | null
  clearResult: boolean
}

type FirstTwo = readonly [string | null, string | null]
/** Los cuatro lugares, en el cruce de reglas-mid-master.md: 1.º A y 2.º B, 1.º B y 2.º A. */
export type SemifinalSlots = [[string | null, string | null], [string | null, string | null]]

export function semifinalSlots(zoneA: FirstTwo, zoneB: FirstTwo): SemifinalSlots {
  return [
    [zoneA[0], zoneB[1]],
    [zoneB[0], zoneA[1]],
  ]
}

const played = (m: KnockoutRow) => m.winner_participant_id !== null

/**
 * Qué cambia en semifinales y final. `fillEmpty`: ocupa también los lugares vacíos (al
 * elegir en un empate o con el botón "Asignar semifinalistas").
 */
export function knockoutUpdates(
  semifinals: readonly KnockoutRow[],
  final: KnockoutRow | null,
  before: SemifinalSlots,
  after: SemifinalSlots,
  { fillEmpty }: { fillEmpty: boolean },
): KnockoutUpdate[] {
  const updates: KnockoutUpdate[] = []
  const out: string[] = [] // ganadores de una semifinal que ya no vale
  const slotsOf = (m: KnockoutRow) => [m.participant_1_id, m.participant_2_id] as const
  const follows = (id: string | null, i: number, side: number) => (id === null ? fillEmpty : id === before[i][side])
  const byHand = semifinals.flatMap((m, i) => slotsOf(m).filter((id, side) => id !== null && !follows(id, i, side)))

  semifinals.slice(0, 2).forEach((semi, i) => {
    const current = slotsOf(semi)
    const next = current.map((id, side) => {
      if (!follows(id, i, side)) return id
      const entrant = after[i][side]
      return byHand.includes(entrant) ? null : entrant // ya está en otro lugar, puesto a mano
    })
    if (next[0] === current[0] && next[1] === current[1]) return
    const clearResult = played(semi)
    if (clearResult) out.push(semi.winner_participant_id!)
    updates.push({ id: semi.id, participant_1_id: next[0], participant_2_id: next[1], clearResult })
  })

  const inFinal = final ? slotsOf(final) : []
  if (final && inFinal.some((id) => id !== null && out.includes(id))) {
    const [a, b] = inFinal.map((id) => (id !== null && out.includes(id) ? null : id))
    updates.push({ id: final.id, participant_1_id: a, participant_2_id: b, clearResult: played(final) })
  }
  return updates
}

/** Los resultados que se borrarían, en palabras: "Semifinal 1: Ana y Bea, 6-4 6-2". */
export function lostKnockoutResults(
  updates: readonly KnockoutUpdate[],
  semifinals: readonly KnockoutRow[],
  final: KnockoutRow | null,
  nameOf: (id: string) => string,
): string[] {
  return updates
    .filter((u) => u.clearResult)
    .map((u) => {
      const index = semifinals.findIndex((m) => m.id === u.id)
      const match = index >= 0 ? semifinals[index] : final!
      const names = [match.participant_1_id, match.participant_2_id].map((id) => (id ? nameOf(id) : "?")).join(" y ")
      return `${index >= 0 ? `Semifinal ${index + 1}` : "Final"}: ${names}, ${match.score ?? "sin marcador"}`
    })
}
