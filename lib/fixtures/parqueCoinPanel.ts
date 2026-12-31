import type { CoinHomeProps } from "@/components/admin/circuito/parque-coin/CoinHome"
import type { CoinPlayerProps } from "@/components/admin/circuito/parque-coin/CoinPlayer"
import { coinBalance, coinReport, lastValidDay } from "@/lib/parque-coin/balance"
import { coinStatement } from "@/lib/parque-coin/statement"
import type { CoinMovement, CoinRule } from "@/lib/parque-coin/types"
import { FIXTURE_PLAYER_NAMES } from "./categories"

// Movimientos inventados para ver y probar la sección Parque Coin del panel en cada estado. No
// entran en ningún escenario del sitio (dataset.ts).

const TODAY = "2028-01-20"
const id = (n: number) => `00000000-0003-4000-9000-${String(n).padStart(12, "0")}`
const LONG_NAMES = ["Fernández de la Cruz Maximiliano Ezequiel", "Santísima Trinidad Bartolomé Constantino"]
const NAMES = [...LONG_NAMES, ...FIXTURE_PLAYER_NAMES]
const ADMIN = "organizador@club.example"

// Solo para nombrar cada movimiento; los valores reales están en la base (038).
const RULES: CoinRule[] = (["monthly_play", "monthly_champion", "streak_2", "interparque_win"] as const).map((concept, i) => ({
  id: i + 1,
  concept,
  coins: 1,
  validFrom: "2027-01-01",
}))
const [PLAY, CHAMPION, STREAK, WIN] = RULES.map((r) => r.id)

const ORIGINS = new Map([
  ["circuito-categoria:a", "Australia Open 2027, Single Caballeros Intermedia"],
  ["circuito-categoria:b", "Roland Garros 2027, Doble Mixto Intermedia"],
  ["interparque-partido:p", `Interparque, 2da edición: ${NAMES[0]} contra ${NAMES[1]}`],
])

const ledger: CoinMovement[] = []
function add(player: number, day: string, amount: number, reason: CoinMovement["reason"], over: Partial<CoinMovement> = {}) {
  const movement: CoinMovement = {
    id: ledger.length + 1, playerId: id(player), recordedPlayerId: id(player), amount, reason, reference: `ref-${ledger.length + 1}`, revision: 1,
    ruleId: null, reversesId: null, creditedAt: `${day}T15:00:00Z`, expiresOn: amount > 0 ? lastValidDay(day) : null, detail: null, createdBy: null, ...over,
  }
  ledger.push(movement)
  return movement
}
const undo = (player: number, day: string, original: CoinMovement, over: Partial<CoinMovement> = {}) =>
  add(player, day, -original.amount, "correction", { reversesId: original.id, reference: String(original.id), ...over, expiresOn: null })
const byHand = (detail: string) => ({ detail, createdBy: ADMIN })

add(1, "2027-01-10", 2, "play", { ruleId: PLAY, reference: "circuito-categoria:a" })
add(1, "2027-01-10", 25, "podium", { ruleId: CHAMPION, reference: "circuito-categoria:a" })
add(1, "2027-02-14", 1, "streak", { ruleId: STREAK, reference: "circuito-mes:2027-02" })
add(1, "2027-02-14", 2, "play", { ruleId: PLAY, reference: "circuito-categoria:b" })
add(1, "2027-03-07", 2, "interparque_win", { ruleId: WIN, reference: "interparque-partido:p" })
const deleted = add(1, "2027-03-14", 2, "interparque_win", { ruleId: WIN, reference: "interparque-partido:borrado" })
undo(1, "2027-03-15", deleted)
add(1, "2027-04-02", -10, "redemption", byHand("Una clase"))
const mistake = add(1, "2027-04-03", -4, "redemption", byHand("Tubo de pelotas"))
undo(1, "2027-04-03", mistake, byHand("Se cargó a otro jugador"))
add(1, "2027-06-01", 30, "adjustment", byHand("Premio del torneo de verano, que se cargó tarde"))
for (let n = 2; n <= 40; n++) add(n, `2027-${String(1 + (n % 9)).padStart(2, "0")}-12`, 2 + ((n * 7) % 50), "podium", { ruleId: CHAMPION, reference: "circuito-categoria:a" })
// Gastó el premio antes de que se corrigiera el resultado.
const spent = add(41, "2027-05-02", 25, "podium", { ruleId: CHAMPION, reference: "circuito-categoria:b" })
add(41, "2027-05-03", -20, "redemption", byHand("Cancha"))
undo(41, "2027-05-10", spent)

const of = (player: number) => ledger.filter((m) => m.playerId === id(player))
const players: CoinHomeProps["players"] = NAMES.map((displayName, i) => ({
  id: id(i + 1),
  displayName,
  coins: coinBalance(of(i + 1), TODAY).available,
  hasMovements: of(i + 1).length > 0,
})).sort((a, b) => b.coins - a.coins)

const nothingPending = { movements: 0, players: 0, coins: 0, unread: [] }
const started: CoinHomeProps = {
  start: { day: "4 de enero de 2027", by: ADMIN },
  pending: nothingPending,
  withoutProfile: [],
  players,
  report: coinReport(ledger, TODAY),
}
const empty = { players: players.map((p) => ({ ...p, coins: 0, hasMovements: false })), report: coinReport([], TODAY) }

export const COIN_HOME_EXAMPLES = {
  "sin empezar": {
    ...started,
    ...empty,
    start: null,
    pending: { movements: 96, players: 64, coins: 1284, unread: [] },
    withoutProfile: [{ label: "2da edición", href: "/panel-interparque/2#fichas", players: 3 }],
  },
  "sin empezar, con una lectura que falló": { ...started, ...empty, start: null, pending: { movements: 2, players: 1, coins: 4, unread: ["los americanos"] } },
  empezado: started,
  "recién empezado": { ...started, ...empty },
  "con pendientes": {
    ...started,
    pending: { movements: 5, players: 3, coins: 31, unread: ["Interparque"] },
    withoutProfile: [
      { label: "2da edición", href: "/panel-interparque/2#fichas", players: 3 },
      { label: "3ra edición", href: "/panel-interparque/3#fichas", players: 1 },
    ],
  },
} satisfies Record<string, CoinHomeProps>

const ficha = (player: number): CoinPlayerProps & { name: string } => ({
  name: NAMES[player - 1],
  playerId: id(player),
  balance: coinBalance(of(player), TODAY),
  rows: coinStatement(of(player), RULES, ORIGINS),
})
export const COIN_PLAYER_EXAMPLES = { "con movimientos": ficha(1), "sin saldo": ficha(41), "sin movimientos": ficha(50) }
