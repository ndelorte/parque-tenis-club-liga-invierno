// Saldo y vencimientos de un jugador (M5, M12) y el reporte del club (M7). Puro, y el único
// lugar donde se calcula: el saldo no se guarda, y la función de la base que canjea (039) recibe
// el de acá y solo comprueba, con el jugador bloqueado, que el libro no cambió desde que se leyó.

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

export const COIN_FLOWS = ["issued", "redeemed", "expired", "corrected", "absorbed"] as const
/**
 * Qué pasó con las monedas: emitidas, canjeadas, vencidas sin usar y descontadas por una
 * corrección o un ajuste. "absorbed" es lo que habría que haber descontado y ya estaba gastado:
 * lo pone el club y no cambia el saldo.
 */
export type CoinFlow = (typeof COIN_FLOWS)[number]
export type CoinFlows = Record<CoinFlow, number>

/** El saldo de un jugador el día `today`. Las reglas, en `replay`. */
export function coinBalance(movements: readonly CoinMovement[], today: string): CoinBalance {
  const { available, lots } = replay(movements, today)
  return { available, lots }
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
 *
 * `count` recibe lo que pasó con cada moneda. Siempre cierra: emitidas menos canjeadas, vencidas
 * y descontadas es lo disponible.
 */
function replay(
  movements: readonly CoinMovement[],
  today: string,
  count: (flow: CoinFlow, coins: number, day: string) => void = () => {},
): CoinBalance {
  const byId = new Map(movements.map((m) => [m.id, m]))
  const annulled = new Set(movements.map((m) => m.reversesId).filter((id) => id !== null && (byId.get(id)?.amount ?? 0) < 0))
  const lots = new Map<number, CoinLot>()
  const absorbed = new Map<string, number>() // por hecho: lo gastado que no se pudo descontar

  /** Descuenta de lo más viejo sin vencer ese día. Devuelve lo que no alcanzó: lo pone el club. */
  const spend = (coins: number, day: string, flow: CoinFlow): number => {
    let left = coins
    for (const lot of inSpendingOrder(lots.values(), day)) {
      const taken = Math.min(left, lot.remaining)
      lot.remaining -= taken
      left -= taken
    }
    count(flow, coins - left, day)
    count("absorbed", left, day)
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
      // Lo que ya venció sin usar queda como vencido.
      if (own.expiresOn >= day) {
        count("corrected", own.remaining, day)
        own.remaining = 0
      }
      const fact = factOf(original)
      absorbed.set(fact, (absorbed.get(fact) ?? 0) + spend(alreadySpent, day, "corrected"))
    } else if (m.amount > 0) {
      const fact = factOf(m)
      const delivered = Math.min(m.amount, absorbed.get(fact) ?? 0)
      absorbed.set(fact, (absorbed.get(fact) ?? 0) - delivered)
      count("issued", m.amount, day)
      count("corrected", delivered, day)
      count("absorbed", -delivered, day)
      lots.set(m.id, { movementId: m.id, remaining: m.amount - delivered, expiresOn: m.expiresOn! })
    } else if (!annulled.has(m.id)) {
      spend(-m.amount, day, m.reason === "redemption" ? "redeemed" : "corrected")
    }
  }

  for (const lot of lots.values()) if (lot.expiresOn < today) count("expired", lot.remaining, lot.expiresOn)
  const left = inSpendingOrder(lots.values(), today)
  return { available: left.reduce((sum, lot) => sum + lot.remaining, 0), lots: left }
}

const factOf = (m: CoinMovement) => `${m.reason}|${m.reference}`

const inSpendingOrder = (lots: Iterable<CoinLot>, day: string): CoinLot[] =>
  [...lots]
    .filter((lot) => lot.remaining > 0 && lot.expiresOn >= day)
    .sort((a, b) => (a.expiresOn < b.expiresOn ? -1 : a.expiresOn > b.expiresOn ? 1 : a.movementId - b.movementId))

export interface CoinReport {
  months: ({ month: string } & CoinFlows)[] // "AAAA-MM", del más viejo al más nuevo, solo con algo que contar
  total: CoinFlows
  available: number
}

const noFlows = (): CoinFlows => ({ issued: 0, redeemed: 0, expired: 0, corrected: 0, absorbed: 0 })

/** Todo el libro, por mes y en total (M7). Emitidas - canjeadas - vencidas - descontadas = disponibles. */
export function coinReport(ledger: readonly CoinMovement[], today: string): CoinReport {
  const months = new Map<string, CoinFlows>()
  const total = noFlows()
  let available = 0
  for (const movements of Map.groupBy(ledger, (m) => m.playerId).values()) {
    available += replay(movements, today, (flow, coins, day) => {
      if (coins === 0) return
      const month = day.slice(0, 7)
      const ofMonth = months.get(month) ?? noFlows()
      ofMonth[flow] += coins
      total[flow] += coins
      months.set(month, ofMonth)
    }).available
  }
  return { months: [...months].sort(([a], [b]) => (a < b ? -1 : 1)).map(([month, flows]) => ({ month, ...flows })), total, available }
}

/** Por qué no se puede canjear esa cantidad, o null si se puede. */
export function redemptionProblem(coins: number, available: number): string | null {
  if (!Number.isInteger(coins) || coins <= 0) return "La cantidad a canjear tiene que ser un número entero mayor a 0."
  if (coins > available) return `No alcanza: el saldo disponible es de ${available}.`
  return null
}
