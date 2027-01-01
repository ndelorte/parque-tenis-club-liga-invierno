import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { buildFixtureTables } from "@/lib/fixtures/dataset"
import { createMemoryClient, type FixtureTables } from "@/lib/fixtures/memoryClient"

// El perfil de jugador y los nombres que llevan a él, prendidos y apagados: solo lee, con la
// clave pública y solo de tablas que el sitio ya publica (X1).

const db = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, unknown>[]>, reads: [] as string[], fail: "", on: true }))
vi.mock("@/lib/players/profiles/enabled", () => ({ profilesEnabled: () => db.on }))
vi.mock("@/lib/supabase/public", () => ({
  createPublicClient: () => ({
    // El cliente en memoria lanza ante cualquier escritura.
    from(table: string) {
      db.reads.push(table)
      const query = createMemoryClient(db.tables).from(table)
      if (table === db.fail) query.then = (ok) => Promise.resolve({ data: null, error: { code: "PGRST205", message: "no existe" }, count: null }).then(ok)
      return query
    },
  }),
}))
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => {
    throw new Error("la página pública usó el service role")
  },
}))
vi.mock("next/cache", () => ({ unstable_cache: <T,>(read: T) => read, revalidatePath: vi.fn() }))
vi.mock("@/app/circuito-del-parque/layout", () => ({ default: () => null })) // sus tipografías son de next/font
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn() }),
}))

import { revalidatePath } from "next/cache"
import RankingPage from "@/app/circuito-del-parque/ranking/page"
import TorneoPage from "@/app/circuito-del-parque/torneos/[edition]/page"
import CategoriaPage from "@/app/circuito-del-parque/torneos/[edition]/[categoria]/page"
import JugadoresLayout from "@/app/jugadores/layout"
import JugadorPage, { generateMetadata } from "@/app/jugadores/[slug]/page"
import sitemap from "@/app/sitemap"
import { getProfileDirectory } from "../players/directory"
import { revalidateLigaPages, revalidatePlayerProfiles } from "../players/revalidate"

const NOW = new Date("2027-06-10T15:00:00Z")
const page = (slug: string, query = {}) => JugadorPage({ params: Promise.resolve({ slug }), searchParams: Promise.resolve(query) })
const render = async (slug: string, query = {}) => renderToStaticMarkup(await page(slug, query))
const ranking = async () => renderToStaticMarkup(await RankingPage({ searchParams: Promise.resolve({ categoria: "caballeros-segunda-single" }) }))

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW })
  db.tables = buildFixtureTables("perfiles", NOW) as FixtureTables
  db.reads = []
  db.fail = ""
  db.on = true
  vi.mocked(revalidatePath).mockClear()
  return () => vi.useRealTimers()
})

describe("perfil prendido", () => {
  it("solo lee, y solo de tablas públicas", async () => {
    const before = structuredClone(db.tables)
    const html = await render("ejemplo-aguaribay-ciro")
    for (const text of ["<span>Aguaribay</span> <span>Ciro</span>", "Récord", "Títulos y finales", "Rivales más frecuentes", "Interparque, 1ra edición", "Liga Invierno 2026"]) {
      expect(html).toContain(text)
    }
    expect(db.tables).toEqual(before)
    const published = /^(players|player_redirects|player_profile_visibility|circuito_(editions|categories|participants|matches|zone_tie_choices|ranking_points|race_exclusions|americanos|americano_categories|americano_results)|mid_master_\w+|tournaments|categories|teams|team_players|rounds|series|court_matches|interparque_\w+)$/
    expect(db.reads.filter((table) => !published.test(table))).toEqual([])
  })

  it("no publica ningún dato personal, aunque estuviera en la ficha", async () => {
    const secrets = { phone: "1155550000", dni: "30111222", email: "privado@example.com", birth_date: "1990-01-31" }
    db.tables.players = db.tables.players.map((p) => ({ ...p, ...secrets }))
    const element = await page("ejemplo-aguaribay-ciro")
    for (const output of [renderToStaticMarkup(element), JSON.stringify(element.props)]) {
      for (const secret of Object.values(secrets)) expect(output).not.toContain(secret)
    }
  })

  it("quien ocultó su récord y sus títulos: no llegan ni al HTML ni a los datos de la página", async () => {
    const element = await page("ejemplo-taruma-lisandro")
    expect(element.props).toMatchObject({ record: null, titles: null })
    const html = renderToStaticMarkup(element)
    expect(html).not.toMatch(/Récord|Títulos|Mejor resultado|ganados,/)
    expect(html).toContain("Historial")
  })

  it("sin la migración 040 se ve todo", async () => {
    db.fail = "player_profile_visibility"
    expect((await page("ejemplo-taruma-lisandro")).props.record).toHaveLength(3)
  })

  it("los filtros salen de la URL y dicen cuántos partidos quedan", async () => {
    const all = (await page("ejemplo-aguaribay-ciro")).props
    const liga = (await page("ejemplo-aguaribay-ciro", { mod: "dobles", comp: "liga" })).props
    expect(liga.history.count).toBeGreaterThan(0)
    expect(liga.history.count).toBeLessThan(all.history.count)
    expect(liga.history.groups.every((g: { competition: string }) => g.competition === "Liga")).toBe(true)
    // El récord es siempre el de todos sus partidos.
    expect(liga.record).toEqual(all.record)
    expect(await render("ejemplo-aguaribay-ciro", { mod: "single", comp: "liga" })).toContain("No hay partidos con esos filtros.")
  })

  it("sin partidos: el perfil existe y lo dice", async () => {
    const html = await render("ejemplo-sin-partidos")
    expect(html).toContain("Sin partidos")
    expect(html).not.toMatch(/Títulos y finales|Mejor resultado|Cara a cara|esos filtros/)
  })

  it("una ficha unida lleva a la vigente, con los filtros; una dirección que no existe da 404", async () => {
    await expect(page("ejemplo-ficha-unida", { comp: "liga" })).rejects.toMatchObject({
      digest: expect.stringMatching(/^NEXT_REDIRECT;.*;\/jugadores\/ejemplo-aguaribay-ciro\?comp=liga;308;/),
    })
    await expect(page("no-existe")).rejects.toMatchObject({ digest: expect.stringContaining("404") })
  })

  it("los nombres del Ranking y de los cuadros llevan al perfil", async () => {
    expect(await ranking()).toMatch(/<a class="cdp-perfil" href="\/jugadores\/ejemplo-[a-z-]+">[^<]+<\/a>/)
    const [edition] = db.tables.circuito_editions.filter((e) => e.status === "active")
    const inEdition = db.tables.circuito_categories.filter((c) => c.edition_id === edition.id)
    const doubles = inEdition.find((c) => c.type === "dobles" && c.draw_size)!
    const html = renderToStaticMarkup(
      await CategoriaPage({ params: Promise.resolve({ edition: String(edition.slug), categoria: String(doubles.slug) }) }),
    )
    expect(html).toMatch(/<\/a> \/ <a class="cdp-perfil"/)
    // Ningún enlace queda adentro de algo oculto para el lector de pantalla.
    expect(html).not.toMatch(/class="cdp-q-lado"[^>]*aria-hidden="true"[^>]*>(?:(?!<\/div>).)*<a /)
  })

  it("si no se pueden leer los perfiles, no hay enlaces pero la página no falla", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {})
    db.fail = "players"
    expect(await getProfileDirectory()).toBeNull()
    expect(log).toHaveBeenCalled()
    log.mockRestore()
  })

  it("cada cambio en un torneo rearma los perfiles", () => {
    revalidatePlayerProfiles()
    revalidateLigaPages()
    expect(vi.mocked(revalidatePath).mock.calls).toEqual([
      ["/jugadores/[slug]", "page"],
      ["/ligas-invierno-verano", "layout"],
      ["/jugadores/[slug]", "page"],
    ])
  })
})

describe("perfil apagado", () => {
  beforeEach(() => {
    db.on = false
  })

  it("404 en cualquier dirección, sin leer nada ni dejarse indexar", async () => {
    for (const slug of ["ejemplo-aguaribay-ciro", "ejemplo-ficha-unida", "no-existe"]) {
      await expect(page(slug)).rejects.toMatchObject({ digest: expect.stringContaining("404") })
      const metadata = await generateMetadata({ params: Promise.resolve({ slug }), searchParams: Promise.resolve({}) })
      expect(metadata).toEqual({ title: "Jugadores | Parque Tenis Club", robots: { index: false } })
    }
    expect(() => JugadoresLayout({ children: null })).toThrow()
    expect(db.reads).toEqual([])
  })

  it("ninguna otra página lo menciona, y son iguales salvo los enlaces", async () => {
    const [edition] = db.tables.circuito_editions.filter((e) => e.status === "active")
    const landing = async () => renderToStaticMarkup(await TorneoPage({ params: Promise.resolve({ edition: String(edition.slug) }) }))
    const unlinked = (html: string) => html.replace(/<a class="cdp-perfil"[^>]*>([^<]*)<\/a>/g, "$1")
    const off = [await ranking(), await landing()]
    for (const html of off) expect(html).not.toMatch(/\/jugadores|cdp-perfil/)
    db.on = true
    expect([await ranking(), await landing()].map(unlinked)).toEqual(off)
  })

  it("no figura en el sitemap y no rearma nada", async () => {
    expect(JSON.stringify(await sitemap())).not.toContain("/jugadores")
    revalidatePlayerProfiles()
    expect(revalidatePath).not.toHaveBeenCalled()
  })
})
