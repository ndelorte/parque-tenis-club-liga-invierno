// Parque Coin: formas del libro y de las reglas (migración 038). Reglas:
// product/reglas-parque-coin.md. Puro.

/** Lo que se gana solo, por un resultado cargado. */
export const AWARD_REASONS = [
  "play", // jugar una categoría
  "streak", // lo que agrega la racha del mes
  "podium", // campeón o finalista
  "repechage", // ganar el repechaje
  "interparque_win", // partido ganado
  "interparque_champion", // campeón de una edición
] as const
export type AwardReason = (typeof AWARD_REASONS)[number]

/** Motivos de un movimiento. Los mismos que acepta la base (038). */
export const COIN_REASONS = [
  ...AWARD_REASONS,
  "adjustment", // ajuste a mano, para arriba o para abajo
  "redemption", // canje
  "correction", // la inversa exacta de otro movimiento
] as const
export type CoinReason = (typeof COIN_REASONS)[number]

/** Cada valor que tiene una regla. Cuántas monedas da está solo en la base (038). */
export const COIN_CONCEPTS = [
  "monthly_play",
  // Lo que se suma a monthly_play en el 2.º, 3.º, 4.º y 5.º mes seguido (y siguientes).
  "streak_2",
  "streak_3",
  "streak_4",
  "streak_5",
  "monthly_champion",
  "monthly_runner_up",
  "monthly_repechage",
  "master_play",
  "master_champion",
  "master_runner_up",
  "americano_play",
  "americano_champion",
  "americano_runner_up",
  "interparque_win",
  "interparque_champion",
] as const
export type CoinConcept = (typeof COIN_CONCEPTS)[number]

export interface CoinRule {
  id: number
  concept: CoinConcept
  coins: number
  validFrom: string // "AAAA-MM-DD"
}

/** Un movimiento del libro. */
export interface CoinMovement {
  id: number // orden en que entró: con él se recorre el libro
  playerId: string // la ficha vigente, aunque se haya anotado en una que después se unió a ella
  recordedPlayerId: string // la ficha en la que está anotado
  amount: number // con signo
  reason: CoinReason
  reference: string // el hecho: una categoría, un mes, un partido... En una corrección, el id que revierte
  revision: number // 1, y sube cada vez que el mismo hecho se corrige y se vuelve a acreditar
  ruleId: number | null
  reversesId: number | null // solo en una corrección
  creditedAt: string // fecha y hora ISO
  expiresOn: string | null // último día en que valen, inclusive. Solo en los ingresos
  detail: string | null
  createdBy: string | null // quién lo hizo, en los manuales
}

/**
 * Lo que se agrega al libro, anotado en la ficha `playerId`. Un canje no: entra por redeemCoins
 * (lib/data/parque-coin).
 */
export type NewCoinMovement = Omit<CoinMovement, "id" | "reason" | "recordedPlayerId"> & { reason: Exclude<CoinReason, "redemption"> }

/** Monedas que le corresponden a un jugador por un hecho. */
export interface CoinAward {
  playerId: string
  amount: number
  reason: AwardReason
  reference: string
  ruleId: number
}

export interface CoinAwards {
  awards: CoinAward[]
  // Los hechos que se pudieron evaluar, hayan dado monedas o no. Lo que no está acá no se
  // toca al conciliar: no haberlo leído no quiere decir que no corresponda.
  evaluated: string[]
}
