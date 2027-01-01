import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { buildFixtureTables } from "@/lib/fixtures/dataset"
import { createMemoryClient, type FixtureTables } from "@/lib/fixtures/memoryClient"

// El perfil de jugador, el cara a cara, su buscador y los nombres que llevan a ellos, prendidos y
// apagados: solo lee, con la clave pública y solo de tablas que el sitio ya publica (X1).

const db = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, unknown>[]>, reads: [] as string[], fail: "", failCode: "PGRST205", on: true }))
vi.mock("@/lib/players/profiles/enabled", () => ({ profilesEnabled: () => db.on }))
vi.mock("@/lib/supabase/public", () => ({
  createPublicClient: () => ({
    // El cliente en memoria lanza ante cualquier escritura.
    from(table: string) {
      db.reads.push(table)
      const query = createMemoryClient(db.tables).from(table)
      if (table === db.fail) query.then = (ok) => Promise.resolve({ data: null, error: { code: db.failCode, message: "no existe" }, count: null }).then(ok)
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
import CaraACaraPage, { generateMetadata as headToHeadMetadata } from "@/app/jugadores/[slug]/vs/[rival]/page"
import BuscarRivalPage, { generateMetadata as searchMetadata } from "@/app/jugadores/[slug]/vs/page"
import sitemap from "@/app/sitemap"
import { getComparableProfiles, getProfileDirectory } from "../players/directory"
import { findPlayer } from "../players/profile"
import { revalidateLigaPages, revalidatePlayerProfiles } from "../players/revalidate"

const NOW = new Date("2027-06-10T15:00:00Z")
const page = (slug: string, query = {}) => JugadorPage({ params: Promise.resolve({ slug }), searchParams: Promise.resolve(query) })
const render = async (slug: string, query = {}) => renderToStaticMarkup(await page(slug, query))
const versus = (slug: string, rival: string) => CaraACaraPage({ params: Promise.resolve({ slug, rival }) })
const search = (slug: string, rival?: string) => BuscarRivalPage({ params: Promise.resolve({ slug }), searchParams: Promise.resolve({ rival }) })
const redirectsTo = (path: string, status: number) => ({ digest: expect.stringMatching(new RegExp(`^NEXT_REDIRECT;[a-z]+;${path.replace("?", "\\?")};${status};`)) })
const notFoundError = { digest: expect.stringContaining("404") }
const secrets = { phone: "1155550000", dni: "30111222", email: "privado@example.com", birth_date: "1990-01-31" }
const published =
  /^(players|player_redirects|player_profile_visibility|circuito_(editions|categories|participants|matches|zone_tie_choices|ranking_points|race_exclusions|americanos|americano_categories|americano_results)|mid_master_\w+|tournaments|categories|teams|team_players|rounds|series|court_matches|interparque_\w+)$/
const ranking = async () => renderToStaticMarkup(await RankingPage({ searchParams: Promise.resolve({ categoria: "caballeros-segunda-single" }) }))

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW })
  db.tables = buildFixtureTables("perfiles", NOW) as FixtureTables
  db.reads = []
  db.fail = ""
  db.failCode = "PGRST205"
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
    expect(db.reads.filter((table) => !published.test(table))).toEqual([])
  })

  it("no publica ningún dato personal, aunque estuviera en la ficha", async () => {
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
    expect(html).not.toMatch(/Títulos y finales|Mejor resultado|Rivales más frecuentes|esos filtros/)
    expect(html).toContain("Comparar con otro jugador")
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
      ["/jugadores", "layout"], // alcanza también al cara a cara
      ["/ligas-invierno-verano", "layout"],
      ["/jugadores", "layout"],
    ])
  })
})

describe("cara a cara prendido", () => {
  const [ciro, largo] = ["ejemplo-aguaribay-ciro", "ejemplo-nombre-largo"]

  it("solo lee, de tablas públicas, y con el historial de uno solo", async () => {
    const before = structuredClone(db.tables)
    const html = renderToStaticMarkup(await versus(ciro, largo))
    for (const text of ["Aguaribay Ciro contra Aguaribay Monteagudo María de los Ángeles", "Aguaribay Ciro ganó 2 de los 3 cruces.", "Los cruces", "Octubre 2026", "Ciro perdió", "con Tarumá Lisandro contra"]) {
      expect(html).toContain(text)
    }
    expect(html).toContain(`href="/jugadores/${ciro}"`)
    expect(html).toContain(`href="/jugadores/${largo}"`)
    expect(db.tables).toEqual(before)
    expect(db.reads.filter((table) => !published.test(table))).toEqual([])
    expect(db.reads.filter((table) => table === "court_matches")).toHaveLength(1)
  })

  it("ningún dato personal, ni en el cara a cara ni en el buscador", async () => {
    db.tables.players = db.tables.players.map((p) => ({ ...p, ...secrets }))
    for (const element of [await versus(ciro, largo), await search(ciro, "a")]) {
      for (const output of [renderToStaticMarkup(element), JSON.stringify(element.props)]) {
        for (const secret of Object.values(secrets)) expect(output).not.toContain(secret)
      }
    }
  })

  it("las dos direcciones dicen lo mismo y tienen la misma principal", async () => {
    const [one, other] = [(await versus(ciro, largo)).props, (await versus(largo, ciro)).props]
    expect([other.total.won, other.total.lost]).toEqual([one.total.lost, one.total.won])
    expect(other.summary).toBe(one.summary)
    const metadata = (slug: string, rival: string) => headToHeadMetadata({ params: Promise.resolve({ slug, rival }) })
    expect(await metadata(ciro, largo)).toMatchObject({
      title: "Aguaribay Ciro vs Aguaribay Monteagudo María de los Ángeles — Cara a cara | Parque Tenis Club",
      alternates: { canonical: `/jugadores/${ciro}/vs/${largo}` },
    })
    expect((await metadata(largo, ciro)).alternates).toEqual({ canonical: `/jugadores/${ciro}/vs/${largo}` })
  })

  it("con cruces se puede indexar; un primer cruce y el buscador, no", async () => {
    const robots = async (rival: string) => (await headToHeadMetadata({ params: Promise.resolve({ slug: ciro, rival }) })).robots
    expect(await robots(largo)).toBeUndefined()
    expect(await robots("ejemplo-sin-partidos")).toEqual({ index: false })
    expect(searchMetadata().robots).toEqual({ index: false })
  })

  it("quien ocultó su récord tiene cara a cara igual, y ahí no sale su récord general (D9)", async () => {
    const { props } = await versus("ejemplo-taruma-lisandro", largo)
    expect(props.total).toEqual({ label: "Total", won: 1, lost: 1 })
    expect(db.reads).not.toContain("player_profile_visibility")
  })

  it("nunca se enfrentaron: primer cruce", async () => {
    const html = renderToStaticMarkup(await versus(ciro, "ejemplo-sin-partidos"))
    expect(html).toContain("Primer cruce")
    expect(html).toContain("Todavía no se cruzaron.")
    expect(html).not.toMatch(/Los cruces|Último cruce/)
  })

  it("no existe: 404; ficha unida: a la vigente; los dos lados iguales: a su perfil", async () => {
    await expect(versus(ciro, "no-existe")).rejects.toMatchObject(notFoundError)
    await expect(versus("no-existe", ciro)).rejects.toMatchObject(notFoundError)
    await expect(versus("ejemplo-ficha-unida", largo)).rejects.toMatchObject(redirectsTo(`/jugadores/${ciro}/vs/${largo}`, 308))
    await expect(versus(largo, "ejemplo-ficha-unida")).rejects.toMatchObject(redirectsTo(`/jugadores/${largo}/vs/${ciro}`, 308))
    await expect(versus(ciro, ciro)).rejects.toMatchObject(redirectsTo(`/jugadores/${ciro}`, 308))
    await expect(versus(ciro, "ejemplo-ficha-unida")).rejects.toMatchObject(redirectsTo(`/jugadores/${ciro}`, 308))
  })

  it("del perfil se llega por cada rival y por el buscador, que anda sin JavaScript", async () => {
    const html = await render(ciro)
    expect(html).toContain(`href="/jugadores/${ciro}/vs/${largo}"`)
    expect(html).not.toContain(`href="/jugadores/${largo}"`)
    expect(html).toMatch(new RegExp(`<form [^>]*action="/jugadores/${ciro}/vs"[^>]*><label for="rival">Comparar con otro jugador</label>`))
  })

  it("buscador: una coincidencia va directo; varias, a elegir; ninguna, lo dice; vacío no rompe", async () => {
    await expect(search(ciro, "ANACAHUITA evaristo")).rejects.toMatchObject(redirectsTo(`/jugadores/${ciro}/vs/ejemplo-anacahuita-evaristo`, 307))
    const several = renderToStaticMarkup(await search(ciro, "quebracho"))
    expect(several.match(/href="\/jugadores\/ejemplo-aguaribay-ciro\/vs\/ejemplo-quebracho-/g)!.length).toBeGreaterThan(1)
    expect(renderToStaticMarkup(await search(ciro, "nadie"))).toContain("No encontramos a otro jugador con “nadie”.")
    for (const empty of [undefined, "", "  "]) {
      const html = renderToStaticMarkup(await search(ciro, empty))
      expect(html).toContain("Comparar con otro jugador")
      expect(html).not.toMatch(/Sin resultados|¿Con quién\?/)
    }
  })

  it("buscador: no ofrece a la misma persona ni a las fichas unidas", async () => {
    const found = (await search(ciro, "aguaribay")).props.result.found.map((p: { slug: string }) => p.slug)
    expect(found).toContain(largo)
    expect(found).not.toContain(ciro)
    expect(found).not.toContain("ejemplo-ficha-unida")
    await expect(search("no-existe", "a")).rejects.toMatchObject(notFoundError)
    await expect(search("ejemplo-ficha-unida", "tala")).rejects.toMatchObject(redirectsTo(`/jugadores/${ciro}/vs?rival=tala`, 308))
  })

  it("si no se pueden leer los jugadores, falla en vez de decir que no hay nadie", async () => {
    const { player } = (await findPlayer(ciro))!
    const log = vi.spyOn(console, "error").mockImplementation(() => {})
    db.fail = "players"
    await expect(getComparableProfiles(player.id)).rejects.toThrow()
    db.fail = "player_redirects" // sin la migración 024 no hay fichas unidas
    expect((await getComparableProfiles(player.id)).length).toBeGreaterThan(0)
    log.mockRestore()
  })
})

describe("sitemap (J4)", () => {
  const urls = async () => (await sitemap()).map((entry) => new URL(entry.url).pathname)
  const profiles = async () => (await urls()).filter((path) => path.startsWith("/jugadores"))

  it("prendido: todos los perfiles vigentes, sin las fichas unidas ni los cara a cara", async () => {
    const current = db.tables.players.map((p) => `/jugadores/${p.slug}`).filter((path) => path !== "/jugadores/ejemplo-ficha-unida")
    expect((await profiles()).sort()).toEqual(current.sort())
    expect(db.reads.filter((table) => !published.test(table))).toEqual([])
  })

  it("apagado: igual que sin perfiles, y sin leer jugadores", async () => {
    const on = await sitemap()
    db.on = false
    db.reads = []
    expect(await sitemap()).toEqual(on.filter((entry) => !entry.url.includes("/jugadores/")))
    expect(db.reads.filter((table) => /^player/.test(table))).toEqual([])
  })

  it("si no se pueden leer los jugadores, sale sin ellos y no falla", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {})
    const before = (await urls()).filter((path) => !path.startsWith("/jugadores"))
    db.fail = "players"
    expect(await urls()).toEqual(before)
    db.fail = "player_redirects"
    db.failCode = "XX000" // no se sabe cuáles están unidas: no va ninguna
    expect(await profiles()).toEqual([])
    db.failCode = "PGRST205" // sin la migración 024 no hay ninguna unida
    expect((await profiles()).length).toBeGreaterThan(0)
    expect(log).toHaveBeenCalled()
    log.mockRestore()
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

  it("el cara a cara y el buscador tampoco responden nada", async () => {
    const [slug, rival] = ["ejemplo-aguaribay-ciro", "ejemplo-nombre-largo"]
    for (const request of [versus(slug, rival), versus(slug, slug), versus("ejemplo-ficha-unida", rival), search(slug, "a"), search(slug)]) {
      await expect(request).rejects.toMatchObject(notFoundError)
    }
    const hidden = { title: "Jugadores | Parque Tenis Club", robots: { index: false } }
    expect(await headToHeadMetadata({ params: Promise.resolve({ slug, rival }) })).toEqual(hidden)
    expect(searchMetadata()).toEqual(hidden)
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

  it("no rearma nada", () => {
    revalidatePlayerProfiles()
    expect(revalidatePath).not.toHaveBeenCalled()
  })
})
