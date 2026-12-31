// Conciliación: qué le falta al libro para decir lo que hoy corresponde (M1, M6). Puro. El
// libro es solo-agregar: un resultado corregido deja la inversa y, si corresponde otra
// cantidad, un ingreso nuevo del mismo hecho con la revisión siguiente. Correrla otra vez no
// agrega nada, y volver al resultado anterior también funciona.

import { getArgentinaDateKey } from "@/lib/dates/argentina"
import { lastValidDay } from "./balance"
import { AWARD_REASONS, type CoinAward, type CoinAwards, type CoinMovement, type NewCoinMovement } from "./types"

/**
 * La inversa exacta de un movimiento: un ingreso que no corresponde o un canje que se anula. Va
 * en la misma ficha que el movimiento, aunque después se haya unido a otra: si la unión se
 * deshace, cada ficha se queda con sus movimientos y sus correcciones.
 */
export function reversalOf(
  movement: CoinMovement,
  now: Date,
  by: { detail: string; createdBy: string } | null = null, // null: automática
): NewCoinMovement {
  return {
    playerId: movement.recordedPlayerId,
    amount: -movement.amount,
    reason: "correction",
    reference: String(movement.id),
    revision: 1,
    ruleId: null,
    reversesId: movement.id,
    creditedAt: now.toISOString(),
    expiresOn: null,
    detail: by?.detail ?? null,
    createdBy: by?.createdBy ?? null,
  }
}

const factOf = (m: { playerId: string; reason: string; reference: string }) => [m.playerId, m.reason, m.reference].join("|")

/**
 * Los movimientos que faltan. `ledger`: todos los de los jugadores de `awards` y todos los de
 * los hechos evaluados. Lo que no está en `evaluated` no se toca.
 */
export function missingMovements({ awards, evaluated }: CoinAwards, ledger: readonly CoinMovement[], now: Date): NewCoinMovement[] {
  const inScope = new Set(evaluated)
  const reversed = new Set(ledger.map((m) => m.reversesId))
  const awardReasons = new Set<string>(AWARD_REASONS)

  const facts = new Map<string, { award: CoinAward | null; movements: CoinMovement[] }>()
  const fact = (of: Parameters<typeof factOf>[0]) => {
    const key = factOf(of)
    const found = facts.get(key) ?? { award: null, movements: [] }
    facts.set(key, found)
    return found
  }
  for (const award of awards) if (inScope.has(award.reference)) fact(award).award = award
  for (const m of ledger) if (awardReasons.has(m.reason) && inScope.has(m.reference)) fact(m).movements.push(m)

  const inverses: NewCoinMovement[] = []
  const credits: NewCoinMovement[] = []
  for (const { award, movements } of facts.values()) {
    // Puede haber más de uno vigente si se unieron dos fichas de la misma persona.
    const standing = movements.filter((m) => !reversed.has(m.id))
    const kept = standing.find((m) => m.amount === award?.amount)
    inverses.push(...standing.filter((m) => m !== kept).map((m) => reversalOf(m, now)))
    if (!award || kept) continue
    credits.push({
      ...award,
      revision: Math.max(0, ...movements.map((m) => m.revision)) + 1,
      reversesId: null,
      creditedAt: now.toISOString(),
      expiresOn: lastValidDay(getArgentinaDateKey(now)),
      detail: null,
      createdBy: null,
    })
  }
  // Primero las inversas: lo que se acredita ahora no paga una corrección de otro hecho.
  return [...inverses, ...credits]
}
