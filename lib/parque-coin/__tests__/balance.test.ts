import { describe, expect, it } from "vitest"
import { isAmericanoInWindow } from "@/lib/circuito/americanoPoints"
import { coinBalance, coinReport, lastValidDay, redemptionProblem } from "../balance"
import { reversalOf } from "../reconcile"
import type { CoinMovement } from "../types"
import { Ledger } from "./helpers"

const at = (day: string) => new Date(`${day}T15:00:00Z`)
const available = (ledger: Ledger, today: string) => coinBalance(ledger.movements, today).available
const undo = (ledger: Ledger, movement: CoinMovement, day: string) => ledger.add([reversalOf(movement, at(day))])

describe("vencimiento (M5, M12)", () => {
  it("vale hasta el día en que cumple 12 meses, inclusive", () => {
    const ledger = new Ledger()
    ledger.put("2027-03-24", 5, "podium", "a", { expiresOn: lastValidDay("2027-03-24") })
    expect(available(ledger, "2028-03-24")).toBe(5)
    expect(available(ledger, "2028-03-25")).toBe(0)
  })

  it("las de un 29 de febrero, hasta el 28 del año siguiente", () => {
    expect(lastValidDay("2028-02-29")).toBe("2029-02-28")
    expect(lastValidDay("2027-02-28")).toBe("2028-02-28")
  })

  it("es el criterio de los americanos en el Ranking, día por día", () => {
    for (let t = Date.UTC(2027, 0, 1); t < Date.UTC(2029, 0, 1); t += 86_400_000) {
      const day = new Date(t).toISOString().slice(0, 10)
      const last = lastValidDay(day)
      const next = new Date(Date.parse(last) + 86_400_000).toISOString().slice(0, 10)
      expect([isAmericanoInWindow(day, last), isAmericanoInWindow(day, next)], day).toEqual([true, false])
    }
  })
})

describe("canje: primero las más viejas (M5)", () => {
  it("gasta lo que vence antes, sin lo ya vencido", () => {
    const ledger = new Ledger()
    ledger.put("2027-01-10", 4, "podium", "vencida")
    ledger.put("2027-05-01", 5, "podium", "vieja")
    ledger.put("2027-08-01", 5, "podium", "nueva")
    ledger.put("2028-02-01", -6, "redemption", "c1")
    expect(coinBalance(ledger.movements, "2028-02-01")).toEqual({ available: 4, lots: [{ movementId: 3, remaining: 4, expiresOn: "2028-08-01" }] })
  })

  it("el día del canje es el de Argentina: a las 23 h del último día todavía valen", () => {
    const ledger = new Ledger()
    ledger.put("2027-05-01", 5, "podium", "a")
    ledger.put("2028-05-01", -5, "redemption", "c1", { creditedAt: "2028-05-02T02:00:00Z" })
    ledger.put("2028-05-02", 3, "podium", "b")
    expect(available(ledger, "2028-05-02")).toBe(3)
  })

  it("se recorre en el orden del libro aunque llegue desordenado", () => {
    const ledger = new Ledger()
    ledger.put("2027-05-01", 5, "podium", "a")
    ledger.put("2027-06-01", -5, "redemption", "c1")
    ledger.put("2027-07-01", 7, "podium", "b")
    expect(coinBalance(ledger.movements.toReversed(), "2027-07-01").available).toBe(7)
  })

  it("no puede superar el saldo ni ser 0, negativo o con decimales", () => {
    expect(redemptionProblem(10, 10)).toBeNull()
    expect(redemptionProblem(11, 10)).toMatch(/disponible es de 10/)
    for (const coins of [0, -1, 1.5, NaN]) expect(redemptionProblem(coins, 10)).toMatch(/entero mayor a 0/)
  })

  it("anularlo devuelve las monedas con su vencimiento", () => {
    const ledger = new Ledger()
    ledger.put("2027-05-01", 5, "podium", "a")
    const redemption = ledger.put("2027-06-01", -5, "redemption", "c1")
    undo(ledger, redemption, "2028-04-30")
    expect(coinBalance(ledger.movements, "2028-05-01").lots).toEqual([{ movementId: 1, remaining: 5, expiresOn: "2028-05-01" }])
    expect(available(ledger, "2028-05-02")).toBe(0)
  })
})

describe("correcciones y ajustes: el saldo nunca baja de 0 (M12)", () => {
  it("sin gastar, descuenta de ese premio y no toca los demás", () => {
    const ledger = new Ledger()
    ledger.put("2027-01-10", 4, "play", "vieja")
    undo(ledger, ledger.put("2027-02-01", 25, "podium", "a"), "2027-02-05")
    expect(coinBalance(ledger.movements, "2027-02-05").lots).toEqual([{ movementId: 1, remaining: 4, expiresOn: "2028-01-10" }])
  })

  it("lo ya gastado sale de lo más viejo hasta donde alcance, y un ingreso posterior no lo paga", () => {
    const ledger = new Ledger()
    const podium = ledger.put("2027-02-01", 25, "podium", "a")
    ledger.put("2027-02-02", -20, "redemption", "c1")
    ledger.put("2027-02-03", 10, "podium", "b")
    undo(ledger, podium, "2027-02-05") // quedan 5 de ese premio y 10 de otro; faltan 20
    expect(available(ledger, "2027-02-05")).toBe(0)
    ledger.put("2027-03-01", 7, "podium", "c")
    expect(available(ledger, "2027-03-01")).toBe(7)
  })

  it("lo que venció sin usar de ese premio no se descuenta de otros", () => {
    const ledger = new Ledger()
    const podium = ledger.put("2027-02-01", 25, "podium", "a")
    ledger.put("2028-01-01", 10, "podium", "b")
    undo(ledger, podium, "2028-03-01")
    expect(available(ledger, "2028-03-01")).toBe(10)
  })

  it("corregir y volver atrás deja el saldo como si no hubiera pasado, también con monedas gastadas", () => {
    const ledger = new Ledger()
    const first = ledger.put("2027-02-01", 25, "podium", "a")
    ledger.put("2027-02-02", -25, "redemption", "c1")
    undo(ledger, first, "2027-02-03")
    ledger.put("2027-02-04", 25, "podium", "a", { revision: 2 })
    expect(available(ledger, "2027-02-04")).toBe(0)
    ledger.put("2027-02-05", 3, "podium", "b")
    expect(available(ledger, "2027-02-05")).toBe(3)
  })

  it("de campeón a finalista con las 25 gastadas, queda en 0", () => {
    const ledger = new Ledger()
    const champion = ledger.put("2027-02-01", 25, "podium", "a")
    ledger.put("2027-02-02", -25, "redemption", "c1")
    undo(ledger, champion, "2027-02-03")
    ledger.put("2027-02-03", 10, "podium", "a", { revision: 2 })
    expect(available(ledger, "2027-02-03")).toBe(0)
  })

  it("si después se anula el canje que las gastó, no vuelven monedas de un premio corregido", () => {
    const ledger = new Ledger()
    const podium = ledger.put("2027-02-01", 25, "podium", "a")
    const redemption = ledger.put("2027-02-02", -25, "redemption", "c1")
    ledger.put("2027-02-03", 10, "podium", "b")
    undo(ledger, podium, "2027-02-04")
    undo(ledger, redemption, "2027-02-05")
    expect(available(ledger, "2027-02-05")).toBe(10)
  })

  it("un ajuste suma o resta, sin pasar de 0", () => {
    const ledger = new Ledger()
    ledger.put("2027-02-01", 5, "adjustment", "x1")
    ledger.put("2027-02-02", -8, "adjustment", "x2")
    ledger.put("2027-02-03", 4, "adjustment", "x3")
    expect(available(ledger, "2027-02-03")).toBe(4)
  })

  it("si falta el movimiento corregido, lanza en vez de inventar un saldo", () => {
    const ledger = new Ledger()
    undo(ledger, ledger.put("2027-02-01", 5, "podium", "a"), "2027-02-02")
    expect(() => coinBalance(ledger.movements.slice(1), "2027-02-02")).toThrow(/falta el movimiento 1/)
  })
})

describe("reporte del club (M7)", () => {
  const report = (ledger: Ledger, today: string) => coinReport(ledger.movements, today)
  const none = { issued: 0, redeemed: 0, expired: 0, corrected: 0, absorbed: 0 }

  it("emitidas, canjeadas y vencidas por mes, en total, y las disponibles hoy", () => {
    const ledger = new Ledger()
    ledger.put("2027-01-10", 27, "podium", "a")
    ledger.put("2027-01-20", 12, "podium", "a", { playerId: "j2" })
    ledger.put("2027-02-05", -20, "redemption", "c1")
    ledger.put("2027-02-06", 5, "adjustment", "x1")
    ledger.put("2027-02-07", -2, "adjustment", "x2", { playerId: "j2" })
    expect(report(ledger, "2028-01-15")).toEqual({
      months: [
        { month: "2027-01", ...none, issued: 39 },
        { month: "2027-02", ...none, issued: 5, redeemed: 20, corrected: 2 },
        { month: "2028-01", ...none, expired: 7 }, // las 7 que le quedaban a j1 de enero
      ],
      total: { ...none, issued: 44, redeemed: 20, expired: 7, corrected: 2 },
      available: 15,
    })
  })

  it("un canje anulado no cuenta, y lo que se corrigió después de gastado lo absorbe el club", () => {
    const ledger = new Ledger()
    const podium = ledger.put("2027-01-10", 25, "podium", "a")
    undo(ledger, ledger.put("2027-01-11", -5, "redemption", "c1"), "2027-01-12")
    ledger.put("2027-01-13", -20, "redemption", "c2")
    undo(ledger, podium, "2027-02-01")
    expect(report(ledger, "2027-02-01")).toMatchObject({ total: { ...none, issued: 25, redeemed: 20, corrected: 5, absorbed: 20 }, available: 0 })
    // Vuelto a acreditar, 20 ya las tenía gastadas: el club no pierde nada.
    ledger.put("2027-02-02", 25, "podium", "a", { revision: 2 })
    expect(report(ledger, "2027-02-02")).toMatchObject({ total: { ...none, issued: 50, redeemed: 20, corrected: 25 }, available: 5 })
  })

  it("corregir un premio ya vencido no cambia lo que venció", () => {
    const ledger = new Ledger()
    const podium = ledger.put("2027-01-10", 25, "podium", "a")
    undo(ledger, podium, "2028-03-01")
    expect(report(ledger, "2028-03-01")).toMatchObject({ total: { ...none, issued: 25, expired: 25 }, available: 0 })
  })

  it("los números cierran siempre: emitidas - canjeadas - vencidas - descontadas = disponibles", () => {
    let seed = 7
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n
    for (let run = 0; run < 60; run++) {
      const ledger = new Ledger()
      const revisions = new Map<string, number>()
      let day = "2027-01-05"
      for (let i = 0; i < 60; i++) {
        day = new Date(Date.parse(day) + random(40) * 86_400_000).toISOString().slice(0, 10)
        const playerId = `j${1 + random(3)}`
        const own = ledger.movements.filter((m) => m.playerId === playerId)
        const balance = coinBalance(own, day).available
        const open = own.filter((m) => m.reason !== "correction" && !own.some((r) => r.reversesId === m.id))
        const action = random(5)
        if (action === 0 && balance > 0) ledger.put(day, -(1 + random(balance)), "redemption", `c${i}`, { playerId })
        else if (action === 1 && open.length > 0) undo(ledger, open[random(open.length)], day)
        else if (action === 2) ledger.put(day, random(2) ? 1 + random(9) : -(1 + random(9)), "adjustment", `x${i}`, { playerId })
        else {
          const reference = `hecho${random(6)}`
          const revision = (revisions.get(playerId + reference) ?? 0) + 1
          revisions.set(playerId + reference, revision)
          ledger.put(day, 1 + random(25), "podium", reference, { playerId, revision })
        }
      }
      const { months, total, available } = report(ledger, day)
      expect(total.issued - total.redeemed - total.expired - total.corrected).toBe(available)
      const players = [...new Set(ledger.movements.map((m) => m.playerId))]
      expect(available).toBe(players.reduce((sum, id) => sum + coinBalance(ledger.movements.filter((m) => m.playerId === id), day).available, 0))
      for (const flow of ["issued", "redeemed", "expired", "corrected", "absorbed"] as const)
        expect(months.reduce((sum, m) => sum + m[flow], 0)).toBe(total[flow])
      expect(total.issued).toBe(ledger.movements.filter((m) => m.amount > 0 && m.reason !== "correction").reduce((sum, m) => sum + m.amount, 0))
    }
  })
})
