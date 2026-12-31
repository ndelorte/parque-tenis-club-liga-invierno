import { describe, expect, it } from "vitest"
import { coinMonth, coinsInPesos, coinStatement, coinsText, signedCoins } from "../statement"
import { COIN_CONCEPTS } from "../types"
import { Ledger, RULES } from "./helpers"

it("monedas y pesos", () => {
  expect([coinsText(1), coinsText(0), coinsText(-1), coinsText(1250)]).toEqual(["1 moneda", "0 monedas", "-1 moneda", "1.250 monedas"])
  expect([coinsInPesos(4), coinsInPesos(1250), coinsInPesos(0)]).toEqual(["$4.000", "$1.250.000", "$0"])
  expect([signedCoins(25), signedCoins(-4)]).toEqual(["+25", "-4"])
  expect(coinMonth("2027-02")).toBe("Febrero de 2027")
})

describe("movimientos en castellano", () => {
  const rule = (concept: string) => RULES.find((r) => r.concept === concept)!.id

  it("del más nuevo al más viejo, con su origen; el día es el de Argentina", () => {
    const ledger = new Ledger()
    ledger.put("2027-01-10", 25, "podium", "circuito-categoria:a", { ruleId: rule("monthly_champion") })
    ledger.put("2027-02-10", 1, "streak", "circuito-mes:2027-02", { ruleId: rule("streak_2"), creditedAt: "2027-02-11T01:00:00Z" })
    expect(coinStatement(ledger.movements, RULES, new Map([["circuito-categoria:a", "Australia Open 2027, Single Caballeros Primera"]]))).toEqual([
      { id: 2, date: "10 de febrero de 2027", title: "Racha: 2.º mes seguido", origin: "Circuito, febrero de 2027", coins: 1, by: null, redemption: null },
      { id: 1, date: "10 de enero de 2027", title: "Campeón", origin: "Australia Open 2027, Single Caballeros Primera", coins: 25, by: null, redemption: null },
    ])
  })

  it("canje, anulación, ajuste y corrección, con lo que se escribió y quién lo hizo", () => {
    const ledger = new Ledger()
    const podium = ledger.put("2027-01-10", 25, "podium", "interparque-partido:x", { ruleId: rule("interparque_win") })
    const redemption = ledger.put("2027-01-11", -5, "redemption", "c", { detail: "Una clase", createdBy: "admin@club" })
    ledger.put("2027-01-12", 5, "correction", "2", { reversesId: redemption.id, detail: "Fue un error", createdBy: "admin@club", expiresOn: null })
    ledger.put("2027-01-13", -1, "adjustment", "x", { detail: "Sobraba una", createdBy: "admin@club" })
    ledger.put("2027-01-14", -25, "correction", "1", { reversesId: podium.id })
    const rows = coinStatement(ledger.movements, RULES, new Map())
    expect(rows.map((r) => [r.title, r.origin, r.redemption])).toEqual([
      ["Corrección de «Partido ganado»", "Interparque, un partido que se borró", null],
      ["Ajuste que resta", "Sobraba una", null],
      ["Canje anulado", "Fue un error", null],
      ["Canje", "Una clase", "annulled"],
      ["Partido ganado", "Interparque, un partido que se borró", null],
    ])
    expect(rows.map((r) => r.by)).toEqual([null, "admin@club", "admin@club", "admin@club", null])
  })

  it("cada concepto tiene su nombre", () => {
    for (const concept of COIN_CONCEPTS) {
      const ledger = new Ledger()
      ledger.put("2027-01-10", 1, "play", "circuito-categoria:a", { ruleId: rule(concept) })
      expect(coinStatement(ledger.movements, RULES, new Map())[0].title, concept).not.toBe("Monedas ganadas")
    }
  })
})
