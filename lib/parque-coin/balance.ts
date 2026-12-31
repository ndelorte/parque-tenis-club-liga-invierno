// Saldo y vencimientos de un jugador (M5, M12). Puro, y el único lugar donde se calcula: el
// saldo no se guarda, y la función de la base que canjea (038) recibe el de acá y solo
// comprueba, con el jugador bloqueado, que el libro no cambió desde que se leyó.

import { getArgentinaDateKey } from "@/lib/dates/argentina"
import type { CoinMovement } from "./types"

/**
 * Último día en que valen las monedas acreditadas ese día ("AAAA-MM-DD"): cuando cumplen 12
 * meses, inclusive. Las de un 29 de febrero, hasta el 28 del año siguiente. Es el criterio de
 * los americanos en el Ranking (isAmericanoInWindow).
 */
export function lastValidDay(creditedOn: string): string {
  const sameDay = `${Number(creditedOn.slice(0, 4)) + 1}${creditedOn.slice(4)}`
  return sameDay.endsWith("-02-29") ? sameDay.replace(/29$/, "28") : sameDay
}

/** Las monedas que quedan de un ingreso. */
export interface CoinLot {
  movementId: number
  remaining: number
  expiresOn: string
}

export interface CoinBalance {
  available: number
  lots: CoinLot[] // lo que hay disponible, en el orden en que se va a gastar
}

/**
 * Recorre los movimientos de un jugador en orden y dice qué le queda el día `today`.
 *
 * - Un canje gasta primero lo que vence antes, de lo no vencido ese día. Uno anulado es como si
 *   no se hubiera hecho: sus monedas siguen con el vencimiento que tenían.
 * - Un ingreso corregido descuenta lo que queda de ese ingreso y, por lo que ya se había
 *   gastado, lo más viejo que tenga. Lo que no alcance lo absorbe el club: el saldo no baja de
 *   0 y otro ingreso no lo paga. Si el mismo hecho se vuelve a acreditar, lo que el jugador ya
 *   gastó de él sin que se le pudiera descontar cuenta como entregado (provisorio, OQ-90).
 */
export function coinBalance(movements: readonly CoinMovement[], today: string): CoinBalance {
  const byId = new Map(movements.map((m) => [m.id, m]))
  const annulled = new Set(movements.map((m) => m.reversesId).filter((id) => id !== null && (byId.get(id)?.amount ?? 0) < 0))
  const lots = new Map<number, CoinLot>()
  const absorbed = new Map<string, number>() // por hecho: lo gastado que no se pudo descontar

  /** Descuenta de lo más viejo sin vencer ese día. Devuelve lo que no alcanzó. */
  const spend = (coins: number, day: string): number => {
    let left = coins
    for (const lot of inSpendingOrder(lots.values(), day)) {
      const taken = Math.min(left, lot.remaining)
      lot.remaining -= taken
      left -= taken
    }
    return left
  }

  for (const m of [...movements].sort((a, b) => a.id - b.id)) {
    const day = getArgentinaDateKey(new Date(m.creditedAt))
    if (m.reason === "correction") {
      const original = byId.get(m.reversesId!)
      if (!original) throw new Error(`Parque Coin: falta el movimiento ${m.reversesId}, que corrige el ${m.id}.`)
      if (annulled.has(original.id)) continue
      const own = lots.get(original.id)!
      const alreadySpent = original.amount - own.remaining
      own.remaining = 0
      const fact = factOf(original)
      absorbed.set(fact, (absorbed.get(fact) ?? 0) + spend(alreadySpent, day))
    } else if (m.amount > 0) {
      const fact = factOf(m)
      const delivered = Math.min(m.amount, absorbed.get(fact) ?? 0)
      absorbed.set(fact, (absorbed.get(fact) ?? 0) - delivered)
      lots.set(m.id, { movementId: m.id, remaining: m.amount - delivered, expiresOn: m.expiresOn! })
    } else if (!annulled.has(m.id)) {
      spend(-m.amount, day)
    }
  }

  const left = inSpendingOrder(lots.values(), today)
  return { available: left.reduce((sum, lot) => sum + lot.remaining, 0), lots: left }
}

const factOf = (m: CoinMovement) => `${m.reason}|${m.reference}`

const inSpendingOrder = (lots: Iterable<CoinLot>, day: string): CoinLot[] =>
  [...lots]
    .filter((lot) => lot.remaining > 0 && lot.expiresOn >= day)
    .sort((a, b) => (a.expiresOn < b.expiresOn ? -1 : a.expiresOn > b.expiresOn ? 1 : a.movementId - b.movementId))

/** Por qué no se puede canjear esa cantidad, o null si se puede. */
export function redemptionProblem(coins: number, available: number): string | null {
  if (!Number.isInteger(coins) || coins <= 0) return "La cantidad a canjear tiene que ser un número entero mayor a 0."
  if (coins > available) return `No alcanza: el saldo disponible es de ${available}.`
  return null
}
