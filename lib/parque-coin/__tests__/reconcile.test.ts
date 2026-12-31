import { describe, expect, it } from "vitest"
import { monthlyAwards } from "../awards"
import { coinBalance } from "../balance"
import { missingMovements } from "../reconcile"
import type { CoinAward, CoinAwards } from "../types"
import { Draw, Ledger, RULES, totals, tournament } from "./helpers"

const NOW = new Date("2027-02-10T01:00:00Z") // 9 de febrero a la noche en Argentina
const REF = "circuito-categoria:c"
const podium = (playerId: string, amount: number, reference = REF): CoinAward => ({ playerId, amount, reason: "podium", reference, ruleId: 6 })
const read = (...awards: CoinAward[]): CoinAwards => ({ awards, evaluated: [REF] })
const reconcile = (ledger: Ledger, awards: CoinAwards) => {
  const missing = missingMovements(awards, ledger.movements, NOW)
  ledger.add(missing)
  return missing.map((m) => [m.playerId, m.reason, m.amount, m.revision])
}
const available = (ledger: Ledger, playerId: string) =>
  coinBalance(ledger.movements.filter((m) => m.playerId === playerId), "2027-02-09").available

describe("conciliación (M1, M6)", () => {
  it("acredita lo que falta con su regla y su vencimiento, y la segunda vez no agrega nada", () => {
    const awards = monthlyAwards([tournament(1, [new Draw(8, "a").finish()]), tournament(2, [new Draw(8, "b").finish()])], RULES, [])
    const ledger = new Ledger()
    reconcile(ledger, awards)
    expect(ledger.movements).toHaveLength(awards.awards.length)
    expect(ledger.movements[0]).toMatchObject({ creditedAt: NOW.toISOString(), expiresOn: "2028-02-09", revision: 1, ruleId: 1 })
    expect(reconcile(ledger, awards)).toEqual([])
    expect(available(ledger, "j1")).toBe(totals(awards).j1)
  })

  it("si cambia el campeón deja la inversa y el nuevo, y volver atrás también funciona", () => {
    const ledger = new Ledger()
    const [a, b] = [read(podium("j1", 25), podium("j2", 10)), read(podium("j2", 25), podium("j1", 10))]
    reconcile(ledger, a)
    expect(reconcile(ledger, b)).toEqual([
      ["j2", "correction", -10, 1], ["j1", "correction", -25, 1],
      ["j2", "podium", 25, 2], ["j1", "podium", 10, 2],
    ])
    expect([available(ledger, "j1"), available(ledger, "j2")]).toEqual([10, 25])
    expect(reconcile(ledger, a)).toHaveLength(4)
    expect(reconcile(ledger, a)).toEqual([])
    expect([available(ledger, "j1"), available(ledger, "j2")]).toEqual([25, 10])
    expect(ledger.movements.filter((m) => m.playerId === "j1" && m.reason === "podium").map((m) => m.revision)).toEqual([1, 2, 3])
  })

  it("un premio que deja de corresponder se revierte una sola vez", () => {
    const ledger = new Ledger()
    reconcile(ledger, read(podium("j1", 25)))
    expect(reconcile(ledger, read())).toEqual([["j1", "correction", -25, 1]])
    expect(reconcile(ledger, read())).toEqual([])
  })

  it("lo que no se leyó completo no se toca: ni se revierte ni se acredita", () => {
    const ledger = new Ledger()
    reconcile(ledger, read(podium("j1", 25)))
    expect(reconcile(ledger, { awards: [], evaluated: [] })).toEqual([])
    expect(reconcile(ledger, { awards: [podium("j2", 25)], evaluated: [] })).toEqual([])
  })

  it("una categoría corregida atrás cambia la racha de los meses siguientes", () => {
    const full = (m: number) => tournament(m, [new Draw(8, `c${m}`).finish()])
    const ledger = new Ledger()
    reconcile(ledger, monthlyAwards([full(1), full(2)], RULES, []))
    const january = new Draw(8, "c1").win("p1", { rival: "p8", walkover: true }).finish() // j8 no se presentó
    expect(reconcile(ledger, monthlyAwards([tournament(1, [january]), full(2)], RULES, []))).toEqual([
      ["j8", "correction", -2, 1], ["j8", "correction", -1, 1],
    ])
  })

  it("los canjes, los ajustes y los premios de otros hechos quedan como están", () => {
    const ledger = new Ledger()
    ledger.put("2027-01-05", 30, "adjustment", REF)
    ledger.put("2027-01-06", -3, "redemption", "c1")
    ledger.put("2027-01-07", 25, "podium", "master-categoria:x")
    expect(reconcile(ledger, read())).toEqual([])
  })
})

describe("dos fichas unidas", () => {
  // El libro llega con todo a nombre de la ficha vigente (lib/data/parque-coin).
  const month = "circuito-mes:2027-03"
  const streak = (amount: number, ...players: string[]): CoinAwards => ({
    awards: players.map((playerId) => ({ playerId, amount, reason: "streak", reference: month, ruleId: 2 })),
    evaluated: [month],
  })
  const merged = (current: number, old: number) => {
    const ledger = new Ledger()
    ledger.put("2027-03-10", current, "streak", month)
    ledger.put("2027-03-10", old, "streak", month, { playerId: "vieja" })
    ledger.redirects.set("vieja", "j1")
    return ledger
  }

  it("la racha del mismo mes en las dos queda una sola vez, y cada corrección en la ficha de su movimiento", () => {
    const same = merged(1, 1)
    expect(reconcile(same, streak(1, "j1"))).toEqual([["vieja", "correction", -1, 1]])
    expect([available(same, "j1"), reconcile(same, streak(1, "j1"))]).toEqual([1, []])

    const higher = merged(1, 2)
    expect(reconcile(higher, streak(3, "j1"))).toEqual([["j1", "correction", -1, 1], ["vieja", "correction", -2, 1], ["j1", "streak", 3, 2]])
    expect(available(higher, "j1")).toBe(3)
  })

  it("unir, conciliar y deshacer la unión: cada ficha conserva un saldo que se puede calcular", () => {
    const ledger = merged(1, 1)
    reconcile(ledger, streak(1, "j1"))
    ledger.redirects.clear()
    expect([available(ledger, "j1"), available(ledger, "vieja")]).toEqual([1, 0])
    // Si a las dos les corresponde, la siguiente conciliación le devuelve la suya a la vieja.
    expect(reconcile(ledger, streak(1, "j1", "vieja"))).toEqual([["vieja", "streak", 1, 2]])
    expect([available(ledger, "j1"), available(ledger, "vieja")]).toEqual([1, 1])
  })
})
