import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))
vi.mock("@/app/actions/parque-coin", () => ({ startCoinsAction: vi.fn(), creditCoinsAction: vi.fn(), redeemCoinsAction: vi.fn(), adjustCoinsAction: vi.fn(), annulRedemptionAction: vi.fn() }))

import { COIN_HOME_EXAMPLES, COIN_PLAYER_EXAMPLES } from "@/lib/fixtures/parqueCoinPanel"
import { CoinHome } from "../CoinHome"
import { CoinPlayer } from "../CoinPlayer"

const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ")
const home = (name: keyof typeof COIN_HOME_EXAMPLES) => renderToStaticMarkup(createElement(CoinHome, COIN_HOME_EXAMPLES[name]))
const player = (name: keyof typeof COIN_PLAYER_EXAMPLES) => renderToStaticMarkup(createElement(CoinPlayer, COIN_PLAYER_EXAMPLES[name]))

describe("portada", () => {
  it("sin empezar dice cuánto se acredita, a cuántos y que no se puede deshacer", () => {
    const html = text(home("sin empezar"))
    expect(html).toContain("1.284 monedas ($1.284.000) para 64 jugadores")
    expect(html).toContain("No se puede deshacer")
    expect(html).toContain("Empezar a acreditar")
    expect(html).toContain("3 jugadores de Interparque no cobran")
    expect(html).not.toContain("Buscar jugador")
  })

  it("si algo no se pudo leer no deja empezar", () => {
    const html = text(home("sin empezar, con una lectura que falló"))
    expect(html).toContain("No se pudo leer: los americanos.")
    expect(html).not.toContain("Empezar a acreditar")
  })

  it("empezado: jugadores con su saldo y el reporte, que cierra", () => {
    const html = text(home("empezado"))
    expect(html).toContain("Está todo acreditado")
    expect(html).toContain("41 jugadores con movimientos")
    const [issued, redeemed, expired, corrected, available] = html
      .match(/([\d.]+) emitidas - ([\d.]+) canjeadas - ([\d.]+) vencidas - ([\d.]+) descontadas = ([\d.]+) disponibles/)!
      .slice(1)
      .map((n) => Number(n.replace(".", "")))
    expect(issued - redeemed - expired - corrected).toBe(available)
    expect(html).toContain("el club absorbió 20 monedas")
    expect(html).not.toContain("Volver a acreditar")
  })

  it("con algo sin acreditar lo avisa y deja volver a correrla", () => {
    const html = home("con pendientes")
    expect(text(html)).toContain("monedas de 3 jugadores")
    expect(text(html)).toContain("No se pudo leer: Interparque.")
    expect(html).toContain("Volver a acreditar")
    expect(html).toContain('href="/panel-interparque/3#fichas"')
  })
})

describe("ficha de un jugador", () => {
  it("saldo en monedas y pesos, vencimientos y movimientos con su origen, sin identificadores", () => {
    const html = player("con movimientos")
    const content = text(html)
    expect(content).toContain("1 de junio de 2028")
    expect(content).toMatch(/\d+ monedas \$\d+\.000/)
    expect(content).toContain("Australia Open 2027, Single Caballeros Intermedia")
    expect(content).toContain("Interparque, un partido que se borró")
    expect(content).toContain("Canje (anulado) Tubo de pelotas")
    expect(content).toContain("por organizador@club.example")
    expect(content).not.toMatch(/circuito-|interparque-|[0-9a-f]{8}-/)
  })

  it("solo se puede anular el canje que no se anuló", () => {
    expect(player("con movimientos").match(/Anular canje/g)).toHaveLength(1)
  })

  it("sin saldo no se puede canjear, y sin movimientos se puede ajustar", () => {
    expect(text(player("sin saldo"))).toContain("No tiene monedas para canjear.")
    const html = text(player("sin movimientos"))
    expect(html).toContain("Todavía no tiene movimientos")
    expect(html).toContain("Sumar monedas")
  })
})
