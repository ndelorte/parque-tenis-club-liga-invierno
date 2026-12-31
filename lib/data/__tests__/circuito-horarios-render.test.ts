import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { buildFixtureTables } from "@/lib/fixtures/dataset"
import { createMemoryClient, type FixtureTables } from "@/lib/fixtures/memoryClient"
import type { FixtureScenario } from "@/lib/fixtures/mode"

// Día, hora y sede en las páginas públicas del Circuito (H5 a H7), sobre los datos de
// ejemplo: qué se ve, cómo lo lee un lector de pantalla y qué pasa si faltan las sedes.

const db = vi.hoisted(() => ({
  tables: {} as Record<string, Record<string, unknown>[]>,
  venuesError: null as { code: string } | null,
}))
vi.mock("@/lib/supabase/public", () => ({
  createPublicClient: () => {
    const client = createMemoryClient(db.tables)
    return {
      from: (table: string) => {
        if (table !== "circuito_venues" || !db.venuesError) return client.from(table as never)
        const query = { select: () => query, order: () => query, then: (resolve: (v: unknown) => unknown) => Promise.resolve({ data: null, error: db.venuesError }).then(resolve) }
        return query
      },
    }
  },
}))
vi.mock("next/cache", () => ({ unstable_cache: <T,>(read: T) => read }))
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn() }),
}))

import MasterCategoriaPage from "@/app/circuito-del-parque/especiales/[edition]/categorias/[slug]/page"
import MasterPage from "@/app/circuito-del-parque/especiales/[edition]/page"
import CategoriaPage from "@/app/circuito-del-parque/torneos/[edition]/[categoria]/page"
import TorneoPage from "@/app/circuito-del-parque/torneos/[edition]/page"
import { Partido } from "@/components/circuito/cuadro"
import type { DrawMatch } from "@/lib/circuito/drawView"
import { matchWhen } from "@/lib/circuito/matchWhen"
import { DEFAULT_VENUE } from "@/lib/circuito/venues"

const NOW = new Date("2027-06-10T15:00:00Z")
const load = (scenario: FixtureScenario, now = NOW) => {
  vi.setSystemTime(now)
  db.tables = buildFixtureTables(scenario, now) as FixtureTables
}
const torneo = async (edition: string) => renderToStaticMarkup(await TorneoPage({ params: Promise.resolve({ edition }) }))
const categoria = async (categoria: string, edition = "circuito-2027-06") =>
  renderToStaticMarkup(await CategoriaPage({ params: Promise.resolve({ edition, categoria }) }))
const master = async (edition: string) => renderToStaticMarkup(await MasterPage({ params: Promise.resolve({ edition }) }))
const masterCategoria = async (edition: string, slug = "caballeros-segunda-single") =>
  renderToStaticMarkup(await MasterCategoriaPage({ params: Promise.resolve({ edition, slug }) }))

const DUCILO_ADDRESS = "Calle 151 esquina 5, Berazategui"
const count = (html: string, text: string) => html.split(text).length - 1

/** Los links que quedan adentro de algo oculto para lector de pantalla o de otro link. */
function badLinks(html: string): string[] {
  const open: { tag: string; hidden: boolean }[] = []
  const bad: string[] = []
  for (const [, close, tag, attributes, selfClosed] of html.matchAll(/<(\/?)([a-z][a-z0-9]*)([^>]*?)(\/?)>/gi)) {
    if (close) {
      open.splice(open.findLastIndex((o) => o.tag === tag))
      continue
    }
    if (tag === "a" && open.some((o) => o.hidden || o.tag === "a")) bad.push(attributes)
    if (!selfClosed && !/^(img|br|input|col|meta|link|path)$/.test(tag)) open.push({ tag, hidden: attributes.includes('aria-hidden="true"') })
  }
  return bad
}
/** Lo que lee un lector de pantalla: sin lo oculto y sin etiquetas. */
function spoken(html: string): string {
  let hidden = 0
  const stack: boolean[] = []
  return html
    .replace(/<(\/?)([a-z][a-z0-9]*)([^>]*)>|([^<]+)/gi, (_all, close, tag, attributes, text) => {
      if (text) return hidden ? "" : text
      if (close) {
        if (stack.pop()) hidden--
      } else {
        stack.push(attributes.includes('aria-hidden="true"'))
        if (stack.at(-1)) hidden++
      }
      return tag === "p" ? " " : ""
    })
    .trim()
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW })
  vi.stubEnv("FINAL_MASTER_YEAR", "")
  db.venuesError = null
  return () => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  }
})

describe("un partido programado", () => {
  const match: DrawMatch = {
    id: "m",
    label: null,
    sides: [
      { name: "Tala Ana", seed: null, known: true, result: null, longestWordEm: 1, widthEm: 2, twoLinesEm: 1 },
      { name: "Ceibo Eva", seed: null, known: true, result: null, longestWordEm: 1, widthEm: 2, twoLinesEm: 1 },
    ],
    state: "ready",
    cells: [],
    ending: null,
    rawScore: null,
    schedule: matchWhen({ date: "2027-01-09", time: "10:00", venueId: null }, [DEFAULT_VENUE]),
    fed: false,
    story: "RELATO",
  }
  const html = (over: Partial<DrawMatch> = {}) => renderToStaticMarkup(createElement(Partido, { match: { ...match, ...over } }))

  it("se lee una sola vez: el relato y después el link, que dice la sede y que abre el mapa", () => {
    expect(spoken(html())).toBe("RELATO Parque Tenis, abrir el mapa")
    expect(badLinks(html())).toEqual([])
    expect(html()).toContain(`href="${DEFAULT_VENUE.mapUrl.replace("&", "&amp;")}"`)
  })

  it("va en el lugar de los casilleros; sin programar, los casilleros vacíos y nada más", () => {
    expect(html()).not.toContain("<b></b>")
    const plain = html({ schedule: null })
    expect(count(plain, "<b></b>")).toBe(6)
    expect(plain).not.toMatch(/cdp-q-cuando|<a |data-programado/)
  })

  it("la caja conserva el alto que tiene sin programar: se mide con los mismos dos lados, que no se ven", () => {
    const [, measure, shown] = html().match(/<div class="cdp-q-medida" aria-hidden="true">(.*)<\/div><div class="cdp-q-lados">(.*)<\/div><div class="cdp-q-cuando">/)!
    expect(measure).toBe(shown)
    expect(count(measure, 'class="cdp-q-lado"')).toBe(2)
    expect(html({ schedule: null })).not.toMatch(/cdp-q-medida|cdp-q-lados/)
  })

  it("sin hora o sin sede, no queda un hueco vacío", () => {
    const schedule = match.schedule!
    expect(html({ schedule: { ...schedule, time: null } })).not.toMatch(/<b[ >]/)
    expect(html({ schedule: { ...schedule, venue: null } })).not.toContain("<a ")
  })
})

describe("páginas con partidos programados", () => {
  it("landing: el renglón de los destacados, la etiqueta y las direcciones una sola vez", async () => {
    load("en-juego")
    const html = await torneo("circuito-2027-06")
    expect(html).toMatch(/<p class="cdp-cuando"><span>(Jueves|Viernes|Sábado) \d+ · \d+:\d\d<\/span> <a class="cdp-sede"/)
    expect(badLinks(html)).toEqual([])
    for (const address of [DEFAULT_VENUE.address, DUCILO_ADDRESS]) expect(count(html, address)).toBe(1)
  })

  it.each([
    ["cuadro de 16", "caballeros-intermedia-single"],
    ["cuadro de 32 con repechaje", "caballeros-segunda-single"],
    ["dobles", "caballeros-segunda-dobles"],
    ["dos zonas", "damas-segunda-single"],
    ["zona única", "caballeros-mas50-primera-single"],
  ])("%s: horarios con las dos sedes, sin links ocultos ni anidados", async (_name, slug) => {
    load("en-juego")
    const html = await categoria(slug)
    expect(html).toContain('class="cdp-q-cuando"')
    expect(html).toContain('<span>Ducilo</span><span class="sr-only">, abrir el mapa</span>')
    expect(badLinks(html)).toEqual([])
    for (const address of [DEFAULT_VENUE.address, DUCILO_ADDRESS]) expect(count(html, address)).toBe(1)
  })

  it("Mid Master y Final Master: el mismo formato", async () => {
    load("master-en-juego")
    for (const edition of ["mid-master-2027", "final-master-2027"]) {
      const html = await masterCategoria(edition)
      expect(html).toMatch(/<div class="cdp-q-cuando"><span aria-hidden="true">(Jue|Vie|Sáb) \d+<\/span>/)
      expect(badLinks(html)).toEqual([])
      expect(count(html, DUCILO_ADDRESS)).toBe(1)
      expect(count(await master(edition), DUCILO_ADDRESS)).toBe(1)
    }
  })

  it("los de 2026 ya jugados se ven como antes: sin horarios ni direcciones", async () => {
    load("en-juego")
    const pages = [
      await torneo("circuito-2026-05"),
      ...(await Promise.all(["caballeros-segunda-single", "damas-segunda-single"].map((slug) => categoria(slug, "circuito-2026-05").catch(() => "")))),
      await master("mid-master-2026"),
      await masterCategoria("final-master-2026"),
    ]
    for (const html of pages) expect(html).not.toMatch(/cdp-q-cuando|cdp-sede|cdp-pie-sedes/)
  })
})

describe("sin poder leer las sedes", () => {
  it("sin la migración 034: día y hora con Parque Tenis", async () => {
    load("en-juego")
    delete db.tables.circuito_venues
    for (const m of db.tables.circuito_matches) delete m.venue_id
    db.venuesError = { code: "PGRST205" }
    const html = await categoria("caballeros-segunda-single")
    expect(html).toContain('class="cdp-q-cuando"')
    expect(html).toContain("<span>Parque Tenis</span>")
    expect(count(html, DEFAULT_VENUE.address)).toBe(1)
    expect(html).not.toContain("Ducilo")
  })

  it("con otro error: día y hora sin etiqueta ni direcciones, y queda en el log", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {})
    load("en-juego")
    db.venuesError = { code: "57014" }
    const pages = [await torneo("circuito-2027-06"), await categoria("caballeros-segunda-single"), await categoria("damas-segunda-single")]
    load("master-en-juego")
    pages.push(await masterCategoria("final-master-2027"), await master("final-master-2027"))
    expect(pages.slice(0, 4).every((html) => /cdp-(q-)?cuando/.test(html))).toBe(true)
    for (const html of pages) expect(html).not.toMatch(/cdp-sede|cdp-pie-sedes|en Parque Tenis|Ducilo/)
    expect(log).toHaveBeenCalledTimes(5)
  })
})
