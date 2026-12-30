import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { FixtureScenario } from "@/lib/fixtures/mode"
import FormPage from "../[edition]/page"
import OpenPage from "../page"

// HTML de las páginas de inscripción, con los datos de ejemplo.

function use(scenario: FixtureScenario, date = "2027-01-15") {
  vi.setSystemTime(new Date(`${date}T15:00:00Z`))
  vi.stubEnv("CIRCUITO_FIXTURES", scenario)
}
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] })
  vi.stubEnv("NODE_ENV", "development")
  vi.stubEnv("VERCEL", "")
  vi.stubEnv("VERCEL_ENV", "")
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

const form = async (edition: string) => renderToStaticMarkup(await FormPage({ params: Promise.resolve({ edition }) }))
const open = async () => renderToStaticMarkup(await OpenPage())

describe("formulario", () => {
  it("abierta: las 18 categorías de 2027 y los textos decididos", async () => {
    use("inscripcion-abierta")
    const html = await form("circuito-2027-02")
    expect(html.match(/type="checkbox"/g)).toHaveLength(18)
    expect(html).toContain("Inscripción abierta")
    expect(html).toContain("La inscripción se paga en el club.")
    expect(html).toMatch(/El club la tiene que confirmar\.<\/b> Si tenés dudas, <a [^>]*wa\.me\/5491134359489[^>]*>escribinos<\/a>/)
  })

  it("con fecha de cierre cargada la muestra, y sigue abierta", async () => {
    use("varias-inscripciones")
    const html = await form("circuito-2027-02")
    expect(html).toContain("Cierra el viernes 29 de enero")
    expect(html).toContain("<form")
    expect(await form("circuito-2027-03")).not.toContain("Cierra")
  })

  it("no nombra la lista de inscriptos, el precio ni el mínimo; sin fecha cargada, tampoco el cierre", async () => {
    use("inscripcion-abierta")
    expect(await form("circuito-2027-02")).not.toMatch(/inscriptos|\$\s?\d|Cierra|mínimo/i)
  })

  it("sin JavaScript los datos no terminan en la dirección", async () => {
    use("inscripcion-abierta")
    expect(await form("circuito-2027-02")).toMatch(/<form[^>]*method="post"/)
  })

  it("cerrada: lo dice y no hay formulario; un torneo que no existe da 404", async () => {
    use("inscripcion-abierta")
    const html = await form("circuito-2027-05")
    expect(html).toContain("La inscripción está cerrada.")
    expect(html).not.toContain("<form")
    await expect(form("no-existe")).rejects.toMatchObject({ digest: expect.stringContaining("404") })
  })
})

describe("inscripciones abiertas", () => {
  it("lista todas, cada una con el enlace a su formulario", async () => {
    use("varias-inscripciones")
    const html = await open()
    expect(html).toContain("2 abiertas")
    expect(html.match(/Cierra el/g)).toHaveLength(1) // solo la que tiene fecha
    const links = [...html.matchAll(/href="(\/circuito-del-parque\/inscripcion\/[^"]+)"/g)].map((m) => m[1])
    expect(links).toEqual(["/circuito-del-parque/inscripcion/circuito-2027-02", "/circuito-del-parque/inscripcion/circuito-2027-03"])
  })

  it("sin ninguna abierta lo dice", async () => {
    use("sin-torneo")
    expect(await open()).toContain("No hay inscripciones abiertas.")
  })
})
