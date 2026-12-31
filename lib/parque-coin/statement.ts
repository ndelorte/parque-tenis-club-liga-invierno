// Cómo se cuenta el libro en el panel (M7): cada movimiento en castellano, con su origen, sin los
// identificadores de adentro. Puro.

import { getArgentinaDateKey } from "@/lib/dates/argentina"
import { dateParts } from "@/lib/dates/dateOnly"
import type { CoinConcept, CoinMovement, CoinRule } from "./types"

/** 1 moneda = $1.000 (D51). */
const PESOS_PER_COIN = 1000

// Topes de lo que se carga a mano, para que un error de tipeo no pase. No son una regla del club.
export const MAX_COINS_BY_HAND = 1000
export const MAX_COIN_DETAIL = 200

/** "$4.000". */
export const coinsInPesos = (coins: number) => `${coins < 0 ? "-" : ""}$${groupThousands(Math.abs(coins) * PESOS_PER_COIN)}`
/** "1 moneda", "1.250 monedas". */
export const coinsText = (coins: number) => `${coinNumber(coins)} ${Math.abs(coins) === 1 ? "moneda" : "monedas"}`
/** "1.250", "-25". */
export const coinNumber = (coins: number) => `${coins < 0 ? "-" : ""}${groupThousands(Math.abs(coins))}`
/** "+25", "-4". */
export const signedCoins = (coins: number) => `${coins > 0 ? "+" : ""}${coinNumber(coins)}`

const groupThousands = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, ".")

/** "9 de febrero de 2028". */
export function coinDay(date: string): string {
  const { day, month, year } = dateParts(date)
  return `${day} de ${month} de ${year}`
}
/** "Febrero de 2027", de "2027-02". */
export function coinMonth(month: string): string {
  const { month: name, year } = dateParts(`${month}-01`)
  return `${name[0].toUpperCase()}${name.slice(1)} de ${year}`
}

const CONCEPT_NAMES: Record<CoinConcept, string> = {
  monthly_play: "Jugó la categoría",
  streak_2: "Racha: 2.º mes seguido",
  streak_3: "Racha: 3.er mes seguido",
  streak_4: "Racha: 4.º mes seguido",
  streak_5: "Racha: 5.º mes seguido o más",
  monthly_champion: "Campeón",
  monthly_runner_up: "Finalista",
  monthly_repechage: "Ganó el repechaje",
  master_play: "Jugó la categoría",
  master_champion: "Campeón",
  master_runner_up: "Finalista",
  americano_play: "Participó",
  americano_champion: "Campeón",
  americano_runner_up: "Finalista",
  interparque_win: "Partido ganado",
  interparque_champion: "Campeón de la edición",
}

// Lo que ya no está en la base: un partido borrado del panel, una categoría que se quitó.
const GONE: Record<string, string> = {
  "circuito-categoria": "Torneo mensual, una categoría que ya no está cargada",
  "master-categoria": "Mid Master o Final Master, una categoría que ya no está cargada",
  "americano-categoria": "Americano, una categoría que ya no está cargada",
  "interparque-partido": "Interparque, un partido que se borró",
  "interparque-edicion": "Interparque, una edición que ya no está cargada",
}

export interface StatementRow {
  id: number // para anular un canje; no se muestra
  date: string // "9 de febrero de 2027"
  title: string
  origin: string | null // torneo y categoría, partido... En un movimiento a mano, lo que se escribió
  coins: number
  by: string | null // quién lo hizo, en los que son a mano
  redemption: "active" | "annulled" | null
}

/**
 * Los movimientos de un jugador, del más nuevo al más viejo. `origins`: el nombre de cada hecho,
 * por referencia (lib/data/parque-coin/names.ts).
 */
export function coinStatement(
  movements: readonly CoinMovement[],
  rules: readonly CoinRule[],
  origins: ReadonlyMap<string, string>,
): StatementRow[] {
  const byId = new Map(movements.map((m) => [m.id, m]))
  const reversed = new Set(movements.map((m) => m.reversesId))
  const concepts = new Map(rules.map((r) => [r.id, r.concept]))

  const originOf = ({ reference }: CoinMovement) => {
    const [kind, value] = reference.split(":")
    if (kind === "circuito-mes") return `Circuito, ${coinMonth(value).toLowerCase()}`
    return origins.get(reference) ?? GONE[kind] ?? null
  }
  const describe = (m: CoinMovement): Pick<StatementRow, "title" | "origin"> => {
    if (m.reason === "redemption") return { title: "Canje", origin: m.detail }
    if (m.reason === "adjustment") return { title: m.amount > 0 ? "Ajuste que suma" : "Ajuste que resta", origin: m.detail }
    if (m.reason === "correction") {
      const original = byId.get(m.reversesId!)
      if (original?.reason === "redemption") return { title: "Canje anulado", origin: m.detail }
      const { title, origin } = original ? describe(original) : { title: "movimiento anterior", origin: null }
      return { title: `Corrección de «${title}»`, origin }
    }
    const concept = concepts.get(m.ruleId!)
    return { title: concept ? CONCEPT_NAMES[concept] : "Monedas ganadas", origin: originOf(m) }
  }

  return [...movements]
    .sort((a, b) => b.id - a.id)
    .map((m) => ({
      id: m.id,
      date: coinDay(getArgentinaDateKey(new Date(m.creditedAt))),
      ...describe(m),
      coins: m.amount,
      by: m.createdBy,
      redemption: m.reason !== "redemption" ? null : reversed.has(m.id) ? "annulled" : "active",
    }))
}
