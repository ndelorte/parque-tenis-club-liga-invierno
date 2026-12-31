import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import sitemap from "@/app/sitemap"
import { Puntos } from "@/components/circuito/ranking-tabla"
import { americanoSlug, hasOwnPage } from "@/lib/circuito/americanoPages"
import { AMERICANOS_CALENDAR_2027 } from "@/lib/circuito/calendar2027"
import type { RankingRow } from "@/lib/circuito/rankingView"
import { getPublicAmericanos } from "@/lib/data/circuito/americanos"
import type { FixtureScenario } from "@/lib/fixtures/mode"
import MasterPage from "../../master/page"
import RegistrationPage from "../../inscripcion/americano/[slug]/page"
import AmericanoPage from "../[slug]/page"
import AmericanosPage from "../page"

// HTML de la sección Americanos, con los datos de ejemplo.

function use(scenario: FixtureScenario, date = "2027-06-10") {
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

const list = async () => renderToStaticMarkup(await AmericanosPage())
const one = async (slug: string) => renderToStaticMarkup(await AmericanoPage({ params: Promise.resolve({ slug }) }))
const form = async (slug: string) => renderToStaticMarkup(await RegistrationPage({ params: Promise.resolve({ slug }) }))
const links = (html: string) => [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1])
const states = (html: string) => [...html.matchAll(/data-estado="(\w+)"/g)].map((m) => m[1])
const slugsWhere = async (test: (a: Awaited<ReturnType<typeof getPublicAmericanos>>[number]) => boolean) =>
  (await getPublicAmericanos()).filter(test).map(americanoSlug)
const redirectsToList = { digest: expect.stringMatching(/NEXT_REDIRECT.*\/circuito-del-parque\/americanos;/) }
const notFound = { digest: expect.stringContaining("404") }

describe("la temporada", () => {
  it.each(["en-juego", "sin-migracion-035"] as const)("%s: sin ninguno creado están las fechas del calendario", async (scenario) => {
    use(scenario, "2027-02-10")
    const html = await list()
    expect(html).toContain("Temporada 2027")
    expect(html).toContain("10 fechas")
    expect(states(html)).toHaveLength(10)
    expect(html.match(/Próximamente/g)).toHaveLength(9)
    expect(links(html)).toEqual([])
    expect(html).not.toContain("Inscripción abierta")
  })

  it("un renglón por fecha, con su estado; solo abiertos y finalizados llevan a su página", async () => {
    use("americanos")
    const html = await list()
    expect(html).toContain(`${states(html).length} fechas`)
    expect(new Set(states(html))).toEqual(new Set(["finished", "upcoming", "registration_open", "anniversary"]))
    expect(html).toContain("Equipo ganador: Los Lapachos del Fondo")
    const withPage = (await slugsWhere(hasOwnPage)).filter((slug) => slug.endsWith("2027"))
    expect(new Set(links(html))).toEqual(new Set(withPage.map((slug) => `/circuito-del-parque/americanos/${slug}`)))
    expect(html).not.toMatch(/inscriptos|\$\s?\d|mínimo/i)
  })

  it("una fecha que pasó sin resultados es solo la fecha y la modalidad, sin un elemento vacío", async () => {
    use("en-juego", "2027-04-01")
    const html = await list()
    const past = '<div class="cdp-am-renglon"><span class="cdp-am-dia">24 mar</span> <span class="cdp-am-mod">Doble</span> </div>'
    expect(html).toContain(past)
    expect(html).not.toContain("Sin resultados")
    expect(html.match(/Próximamente/g)).toHaveLength(7)
  })

  it("una página guardada antes no muestra «Próximamente» en una fecha que ya pasó", async () => {
    use("en-juego", "2027-03-24")
    const html = await list()
    expect(html.match(/data-pendiente="/g)).toHaveLength(9)
    const run = (now: string) => {
      vi.setSystemTime(new Date(now))
      const elements = [...html.split("<script>")[0].matchAll(/data-pendiente="([^"]+)"/g)].map(([, date]) => ({
        date,
        hidden: false,
        getAttribute: () => date,
      }))
      new Function("document", html.match(/<script>([^]*?)<\/script>/)![1])({ querySelectorAll: () => elements })
      return elements.filter((e) => e.hidden).map((e) => e.date)
    }
    expect(run("2027-03-24T23:59:00-03:00")).toEqual([])
    expect(run("2027-03-25T00:00:00-03:00")).toEqual(["2027-03-24"])
    expect(run("2027-04-02T12:00:00-03:00")).toEqual(["2027-03-24", "2027-03-26"])
  })

  it("uno que cambió de fecha se ve solo en la nueva; su dirección vieja lleva a la lista", async () => {
    use("americanos") // el mixto del 9 de julio, pasado al 9 de agosto
    const html = await list()
    expect(html).toContain("9 ago")
    expect(html).not.toContain("9 jul")
    await expect(one("mixto-9-julio-2027")).rejects.toMatchObject(redirectsToList)
    await expect(form("mixto-9-julio-2027")).rejects.toMatchObject(redirectsToList) // y la de su formulario
  })

  it("con varios abiertos están todos arriba, por fecha", async () => {
    use("americanos-abiertos")
    const open = (await list()).split("Las fechas")[0]
    expect(open.match(/Ver e inscribirme/g)).toHaveLength(3)
    expect(links(open)).toEqual((await slugsWhere((a) => a.registration_open)).map((slug) => `/circuito-del-parque/americanos/${slug}`))
  })
})

describe("un americano", () => {
  it("abierto: aviso, categorías y el enlace a su formulario, sin inscriptos", async () => {
    use("americanos-abiertos")
    for (const slug of await slugsWhere((a) => a.registration_open)) {
      const html = await one(slug)
      expect(html).toContain("La inscripción se paga en el club.")
      expect(html.includes("Se juega en pareja")).toBe(!slug.startsWith("single"))
      expect(links(html)).toEqual(["/circuito-del-parque/americanos", `/circuito-del-parque/inscripcion/americano/${slug}`])
      expect(html).not.toMatch(/inscriptos|confirmad|\$\s?\d|mínimo/i)
    }
  })

  it("finalizado: los escalones con sus puntos y las parejas completas", async () => {
    use("americanos")
    const [doble] = await slugsWhere((a) => a.status === "finished" && a.kind === "doble")
    const html = await one(doble)
    for (const text of ["Finalizado", "Campeones", "Subcampeones", "Semifinal", "Cuartos", "250", "puntos a cada uno"]) expect(html).toContain(text)
    expect(html).toMatch(/1 categoría, \d+ parejas/)
    // Con los perfiles prendidos, cada nombre es un enlace.
    expect(html.replace(/<a class="cdp-perfil"[^>]*>|<\/a>/g, "")).toMatch(/<b [^>]*>[^<]+ <i>y<\/i> [^<]+<\/b>/)
  })

  it("con los resultados cargados y sin publicar, no se ve: lleva a la lista", async () => {
    use("americanos")
    const hidden = await slugsWhere((a) => a.kind !== "aniversario" && !hasOwnPage(a))
    expect(hidden.length).toBeGreaterThan(1)
    for (const slug of hidden) await expect(one(slug)).rejects.toMatchObject(redirectsToList)
  })

  it("del calendario sin crear, a la lista; el Aniversario y uno que no existe, 404", async () => {
    use("en-juego", "2027-02-10")
    await expect(one("doble-24-marzo-2027")).rejects.toMatchObject(redirectsToList)
    for (const slug of ["aniversario-3-octubre-2027", "single-24-marzo-2027", "cualquiera"])
      await expect(one(slug)).rejects.toMatchObject(notFound)
  })
})

describe("su formulario", () => {
  it("solo las categorías de ese americano", async () => {
    use("americanos-abiertos")
    for (const { categories, ...americano } of (await getPublicAmericanos()).filter((a) => a.registration_open)) {
      const html = await form(americanoSlug(americano))
      expect(html.match(/type="checkbox"/g)).toHaveLength(categories.length)
      expect(html).toMatch(/<form[^>]*method="post"/)
      expect(html).not.toMatch(/inscriptos|\$\s?\d|mínimo/i)
    }
  })

  it("cerrada lo dice; del calendario sin crear, a la lista; uno que no existe, 404", async () => {
    use("americanos")
    const [finished] = await slugsWhere((a) => a.status === "finished" && a.kind === "single")
    const html = await form(finished)
    expect(html).toContain("La inscripción está cerrada.")
    expect(html).not.toContain("<form")
    await expect(form(americanoSlug(AMERICANOS_CALENDAR_2027[0]))).rejects.toMatchObject(redirectsToList)
    await expect(form("doble-25-marzo-2027")).rejects.toMatchObject(notFound)
  })
})

describe("Master", () => {
  it("en juego primero; el Mid Master que nunca se publicó no lleva enlace", async () => {
    use("master-en-juego")
    const playing = renderToStaticMarkup(await MasterPage())
    expect(playing.match(/En juego/g)).toHaveLength(2)
    expect(links(playing)).toHaveLength(2)
    use("vacio")
    expect(links(renderToStaticMarkup(await MasterPage()))).toEqual(["/circuito-del-parque/final-master"])
  })
})

describe("mapa del sitio", () => {
  it("suma la sección y solo los americanos con página", async () => {
    use("americanos")
    const paths = (await sitemap()).map((entry) => new URL(entry.url).pathname)
    expect(paths).toContain("/circuito-del-parque/master")
    expect(paths.filter((path) => path.startsWith("/circuito-del-parque/americanos"))).toEqual([
      "/circuito-del-parque/americanos",
      ...(await slugsWhere(hasOwnPage)).map((slug) => `/circuito-del-parque/americanos/${slug}`),
    ])
  })
})

describe("puntos de un jugador en el Ranking", () => {
  const row: RankingRow = {
    id: "p",
    name: "Lapacho Ciro",
    longestWordEm: 3,
    position: 1,
    band: "first",
    tournaments: 0,
    points: 250,
    breakdown: [null],
    americanos: [
      { id: "a", points: 250, detail: "26 mar · Campeón", counts: true },
      { id: "b", points: 10, detail: "2 abr · Participó", counts: false },
    ],
  }
  const columns = [{ id: "e", month: "Enero", name: "Australia Open", isGrandSlam: true }]
  const html = (props: { columns: typeof columns; row: RankingRow }) => renderToStaticMarkup(createElement(Puntos, props))

  it("con puntos solo de americanos: ninguna barra y el que no cuenta, dicho con palabras", () => {
    const shown = html({ columns, row })
    expect(shown).not.toMatch(/--parte|NaN|Infinity/)
    expect(shown).toContain("Cuentan los 3 mejores")
    expect(shown.match(/No cuenta/g)).toHaveLength(1)
    expect(shown).toContain("<s>10</s>")
    expect(html({ columns: [], row: { ...row, breakdown: [] } })).not.toContain("cdp-k-torneos")
  })

  it("sin americanos, solo los torneos", () => {
    expect(html({ columns, row: { ...row, breakdown: [2000], americanos: [] } })).not.toContain("Americano")
  })
})
