import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const supabaseJs = vi.hoisted(() => ({
  createClient: vi.fn(() => {
    throw new Error("intentó conectarse a Supabase")
  }),
}))
vi.mock("@supabase/supabase-js", () => supabaseJs)
// El selector de categoría navega con el router, que acá no está montado.
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn() }),
}))
// next/font solo existe compilado por Next; el layout del Circuito carga sus tipografías.
vi.mock("@/lib/fonts/circuito", () => ({ circuitoFontVariables: "" }))

import CircuitoLayout from "@/app/circuito-del-parque/layout"
import CircuitoPage from "@/app/circuito-del-parque/page"
import RankingPage from "@/app/circuito-del-parque/ranking/page"
import CategoriaPage from "@/app/circuito-del-parque/torneos/[edition]/[categoria]/page"
import TorneosPage from "@/app/circuito-del-parque/torneos/page"
import TorneoPage from "@/app/circuito-del-parque/torneos/[edition]/page"
import { categoryRound, isCompactCategoryList } from "@/lib/circuito/categoryRound"
import { categoryStatus } from "@/lib/circuito/categoryStatus"
import { selectFeaturedMatches } from "@/lib/circuito/featuredMatches"
import { CIRCUITO_CATEGORIES_2027 } from "@/lib/circuito/fixedCategories"
import { CIRCUITO_FORMAT_SPEC } from "@/lib/circuito/formatSpec"
import { selectDrawRule } from "@/lib/circuito/generateBracket"
import { repechajeSyncState } from "@/lib/circuito/repechajeSync"
import type { BracketSlotMatch } from "@/lib/circuito/syncBracketSlots"
import { toConfirmIds } from "@/lib/circuito/toConfirm"
import { getCircuitoCategoriesForEdition } from "@/lib/data/circuito/categories"
import { getCircuitoEditions } from "@/lib/data/circuito/editions"
import { getCircuitoMatches } from "@/lib/data/circuito/matches"
import { getCircuitoParticipants } from "@/lib/data/circuito/participants"
import { getAnnualCircuitRanking } from "@/lib/data/circuito/ranking"
import type { CircuitoMatchRow } from "@/lib/data/circuito/types"
import { readCategoryTieChoices } from "@/lib/data/circuito/zoneTies"
import { getCategoriesForTournament } from "@/lib/data/categories"
import { getCurrentFinalMasterEdition } from "@/lib/data/final-master"
import { getEnJuego } from "@/lib/data/home"
import { getMmActiveEdition, getMmCategoriesForPublic, getMmEditions } from "@/lib/data/mid-master"
import { getPlayerBySlug } from "@/lib/data/players"
import { getPlayerHistory } from "@/lib/data/players/history"
import { getRoundsWithSeries } from "@/lib/data/series"
import { getTeamsWithPlayersByCategory } from "@/lib/data/teams"
import { getTournamentBySlug } from "@/lib/data/tournaments"
import { isUuid } from "@/lib/uuid"
import { FIXTURE_CATEGORIES, FIXTURE_PLAYER_NAMES } from "../categories"
import { buildFixtureTables } from "../dataset"
import type { FixtureRow } from "../memoryClient"
import { FIXTURE_SCENARIOS, type FixtureScenario } from "../mode"

function use(scenario: FixtureScenario, date = "2027-06-10") {
  vi.setSystemTime(new Date(`${date}T15:00:00Z`))
  vi.stubEnv("CIRCUITO_FIXTURES", scenario)
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] })
  vi.stubEnv("NODE_ENV", "development")
  vi.stubEnv("VERCEL", "")
  vi.stubEnv("VERCEL_ENV", "")
  vi.stubEnv("FINAL_MASTER_YEAR", "")
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllEnvs()
  expect(supabaseJs.createClient).not.toHaveBeenCalled()
})

const toSlot = (m: CircuitoMatchRow): BracketSlotMatch => ({
  id: m.id,
  bracket: m.bracket,
  round: m.round_number,
  position: m.position,
  zone: m.zone,
  participantAId: m.participant_a_id,
  participantBId: m.participant_b_id,
  winnerId: m.winner_id,
  score: m.score,
})

const activeEditions = async () => (await getCircuitoEditions()).filter((e) => e.status === "active")

async function categoriesOf(editionId: string) {
  const categories = await getCircuitoCategoriesForEdition(editionId)
  return Promise.all(
    categories.map(async (category) => {
      const [participants, matches, tieChoices] = await Promise.all([
        getCircuitoParticipants(category.id),
        getCircuitoMatches(category.id),
        readCategoryTieChoices("category_id", category.id),
      ])
      return { category, participants, matches, tieChoices, status: categoryStatus(category.draw_size ?? 0, matches, {}) }
    }),
  )
}

describe("escenarios, leídos con lib/data", () => {
  // Enero (sin meses anteriores en el año), julio (Mid Master) y diciembre.
  it.each(["2027-01-15", "2027-07-10", "2026-12-29"])("en-juego (%s): un solo torneo en juego, el del mes", async (date) => {
    use("en-juego", date)
    const active = await activeEditions()
    expect(active.map((e) => `${e.year}-${String(e.month).padStart(2, "0")}`)).toEqual([date.slice(0, 7)])
    expect(await getMmActiveEdition()).toBeNull()
  })

  it("en-juego cubre cuadros de 8, 16 y 32, los tres formatos de zona y categorías sin sortear y terminadas", async () => {
    use("en-juego")
    const [edition] = await activeEditions()
    const categories = await categoriesOf(edition.id)
    expect(categories).toHaveLength(18)

    const mainRound1 = (size: number) =>
      categories.filter(
        (c) => (c.category.draw_size ?? 0) >= 8 && c.matches.filter((m) => m.bracket === "main" && m.round_number === 1).length === size / 2,
      )
    for (const size of [8, 16, 32]) expect(mainRound1(size).length).toBeGreaterThan(0)
    for (const inscriptos of [4, 5, 6, 7]) expect(categories.some((c) => c.category.draw_size === inscriptos)).toBe(true)

    expect(categories.some((c) => c.participants.length > 0 && c.matches.length === 0)).toBe(true)
    expect(categories.some((c) => c.participants.length === 0)).toBe(true)
    expect(categories.filter((c) => c.status.kind === "finished").length).toBeGreaterThan(0)
    expect(categories.filter((c) => c.status.kind === "live").length).toBeGreaterThanOrEqual(7)
    expect(categories.some((c) => c.matches.some((m) => m.is_walkover))).toBe(true)
    expect(categories.some((c) => toConfirmIds(c.participants).size > 0)).toBe(true)
  })

  it("en-juego tiene una final con los dos finalistas y otra categoría con un finalista y una semifinal pendiente", async () => {
    use("en-juego")
    const [edition] = await activeEditions()
    const rounds = Object.fromEntries(
      (await categoriesOf(edition.id)).map(({ category, matches }) => {
        const main = matches.filter((m) => m.bracket === "main")
        const last = Math.max(0, ...main.map((m) => m.round_number))
        const final = main.find((m) => m.round_number === last)
        return [
          category.slug,
          {
            finalists: [final?.participant_a_id, final?.participant_b_id].filter(Boolean).length,
            finalPlayed: !!final?.winner_id,
            semisPending: main.filter((m) => m.round_number === last - 1 && !m.winner_id).length,
          },
        ]
      }),
    )
    expect(rounds["caballeros-primera-single"]).toEqual({ finalists: 2, finalPlayed: false, semisPending: 0 })
    expect(rounds["caballeros-intermedia-single"]).toEqual({ finalists: 1, finalPlayed: false, semisPending: 1 })
  })

  it("en-juego tiene una zona terminada con los tres primeros empatados en partidos, sets y games", async () => {
    use("en-juego")
    const [edition] = await activeEditions()
    const { matches, participants } = (await categoriesOf(edition.id)).find((c) => c.category.slug === "damas-primera-single")!
    const zone = matches.filter((m) => m.round_number === 1)
    expect(zone.every((m) => m.winner_id)).toBe(true)
    const wins = participants.map((p) => zone.filter((m) => m.winner_id === p.id).length).sort()
    expect(wins).toEqual([0, 2, 2, 2])
    expect(new Set(zone.map((m) => m.score))).toEqual(new Set(["6-4 6-4", "4-6 4-6"]))
  })

  it("en-juego: ronda y destacados de cada categoría con las reglas de 2027", async () => {
    use("en-juego")
    const [edition] = await activeEditions()
    const categories = await categoriesOf(edition.id)
    const rounds = categories.map(({ category, matches, tieChoices }) => {
      const { label } = categoryRound({ year: edition.year, drawSize: category.draw_size, matches, tieChoices })
      return `${category.slug}: ${label}`
    })
    expect(rounds).toEqual([
      "caballeros-primera-single: Final",
      "caballeros-intermedia-single: Semifinales",
      "caballeros-segunda-single: Octavos de final",
      "caballeros-tercera-single: 16avos de final",
      "caballeros-mas50-primera-single: Zonas",
      "caballeros-mas50-segunda-single: Zonas",
      "damas-primera-single: Zonas", // empate a definir
      "damas-intermedia-single: Semifinales",
      "damas-segunda-single: Zonas",
      "caballeros-primera-dobles: Finalizado",
      "caballeros-intermedia-dobles: Cuartos de final",
      "caballeros-segunda-dobles: Octavos de final",
      "damas-primera-dobles: Final", // empate que ya definió el organizador
      "damas-intermedia-dobles: Zonas", // empate a definir en el segundo puesto
      "damas-segunda-dobles: Sin sortear",
      "mixto-primera-dobles: Sin sortear",
      "mixto-intermedia-dobles: Semifinales",
      "mixto-segunda-dobles: Sin sortear",
    ])

    const featured = selectFeaturedMatches(
      categories.map(({ category, ...rows }) => ({ ...category, drawSize: category.draw_size, ...rows })),
      edition.year,
    )
    expect(featured.slice(0, 3).map((f) => `${f.category.slug}: ${f.label}`)).toEqual([
      "caballeros-primera-single: Final",
      "caballeros-intermedia-single: Semifinales",
      "caballeros-intermedia-single: Final",
    ])
    expect(featured.every((f) => ["Final", "Semifinales"].includes(f.label))).toBe(true)
  })

  it("inicio: ninguna categoría llegó a semifinales y hay un cuadro de más de 32", async () => {
    use("inicio")
    const [edition, ...others] = await activeEditions()
    expect(others).toEqual([])
    const drawn = (await categoriesOf(edition.id)).filter((c) => c.matches.length > 0)
    expect(drawn.some((c) => (c.category.draw_size ?? 0) > 32)).toBe(true)
    for (const { matches } of drawn) expect(matches.every((m) => m.round_number === 1 || !m.winner_id)).toBe(true)
  })

  it("la página del cuadro muestra W.O., retiro, cuadro de más de 32 y categoría sin sortear", async () => {
    const html = async (categoria: string) => {
      const params = Promise.resolve({ edition: "circuito-2027-06", categoria })
      return renderToStaticMarkup(await CategoriaPage({ params }))
    }
    use("en-juego")
    const segunda = await html("caballeros-segunda-single")
    expect(segunda).toContain("W.O.")
    expect(segunda).toContain("Ret.")
    expect(segunda).toContain("Repechaje")
    expect(segunda.match(/<h1/g)).toHaveLength(1)

    use("inicio")
    const grande = await html("caballeros-tercera-single")
    expect(grande).toContain("Cuadro de 64")
    expect(grande).toContain("Este cuadro todavía no se puede ver en la página.")
    expect(await html("caballeros-segunda-dobles")).toContain("Sin sortear")
  })

  it("la página de zonas: tablas, semifinales, final y partidos, en ese orden; empate y W.O.", async () => {
    use("en-juego")
    const html = async (categoria: string) => {
      const params = Promise.resolve({ edition: "circuito-2027-06", categoria })
      return renderToStaticMarkup(await CategoriaPage({ params }))
    }
    const headings = [...(await html("damas-intermedia-single")).matchAll(/<h[1-3][^>]*>(.*?)<\/h[1-3]>/g)].map((m) => m[1])
    expect(headings.slice(1)).toEqual([
      "Zona A", "Zona B", "Semifinales", "Semifinal 1", "Semifinal 2", "Final", "Partidos", "Zona A", "Zona B",
    ].map((text) => (text.startsWith("Semifinal ") ? expect.stringContaining("Semifinal ") : text)))
    const tied = await html("damas-primera-single")
    expect(tied).toContain("Empate, a definir")
    expect(tied).not.toContain("Los dos primeros pasan")
    // Un renglón por inscripto, con la línea de corte debajo del segundo.
    const table = (page: string) => [...page.matchAll(/<tr( class="cdp-z-corte")?/g)].slice(1).map((m) => !!m[1])
    const four = await html("caballeros-mas50-primera-single")
    expect(four).toContain("W.O.")
    expect(four).toContain("Los dos primeros pasan a la final")
    expect(table(four)).toEqual([false, false, true, false, false])
    expect(await html("damas-segunda-single")).toContain("Los dos primeros pasan a semifinales")
    expect(await html("caballeros-mas50-segunda-single")).not.toContain("cdp-z-corte")
  })

  it.each(["2027-06-10", "2026-12-29"])("inscripcion-abierta (%s): pocas categorías y abierta la del mes siguiente", async (date) => {
    use("inscripcion-abierta", date)
    const editions = await getCircuitoEditions()
    const [active, ...others] = editions.filter((e) => e.status === "active")
    expect(others).toEqual([])
    const open = editions.filter((e) => e.registration_open)
    expect(open.map((e) => [e.slug, e.status])).toEqual([
      [date.startsWith("2027") ? "circuito-2027-07" : "circuito-2027-01", "upcoming"],
    ])
    const drawn = (await categoriesOf(active.id)).filter((c) => c.category.draw_size)
    expect(isCompactCategoryList(drawn.length)).toBe(false)
  })

  it.each([
    ["varias-inscripciones", "2027-01-15", 1, ["circuito-2027-02", "circuito-2027-03"]],
    ["varias-inscripciones", "2026-12-29", 1, ["circuito-2027-01", "circuito-2027-02"]],
    ["proximos-con-inscripcion", "2027-01-15", 0, ["circuito-2027-01", "circuito-2027-02"]],
  ] as const)("%s (%s): más de una inscripción abierta", async (scenario, date, active, open) => {
    use(scenario, date)
    expect(await activeEditions()).toHaveLength(active)
    const editions = await getCircuitoEditions()
    expect(editions.filter((e) => e.registration_open).map((e) => e.slug).sort()).toEqual(open)
  })

  it("varios-en-juego: dos torneos en juego", async () => {
    use("varios-en-juego", "2027-01-15")
    expect((await activeEditions()).map((e) => e.slug)).toEqual(["circuito-2027-01", "circuito-2026-12"])
  })

  it("sin-torneo: nada en juego, el del mes por empezar y anteriores terminados", async () => {
    use("sin-torneo")
    const editions = await getCircuitoEditions()
    expect(editions.filter((e) => e.status === "active")).toEqual([])
    expect(editions.find((e) => e.year === 2027 && e.month === 6)?.status).toBe("upcoming")
    expect(editions.find((e) => e.year === 2027 && e.month === 5)?.status).toBe("finished")
    expect((await getMmEditions()).every((e) => e.status === "finished")).toBe(true)
  })

  it("master-en-juego: Mid Master y Final Master en juego, con categorías en cada etapa y 8 clasificados", async () => {
    use("master-en-juego")
    expect(await activeEditions()).toEqual([])
    const editions = [await getMmActiveEdition(), await getCurrentFinalMasterEdition()]
    expect(editions.map((e) => e?.slug)).toEqual(["mid-master-2027", "final-master-2027"])
    for (const edition of editions) {
      const categories = await getMmCategoriesForPublic(edition!)
      expect(categories.some((c) => c.zones.every((z) => z.participants.length === 4))).toBe(true)
      expect(categories.some((c) => c.knockout.final.winnerId)).toBe(true)
      expect(categories.some((c) => !c.knockout.final.winnerId && c.knockout.final.participantAId)).toBe(true)
      expect(categories.some((c) => c.knockout.semifinal1.winnerId && !c.knockout.semifinal2.winnerId)).toBe(true)
      expect(categories.some((c) => c.zones[0].matches.some((m) => m.status !== "played"))).toBe(true)
      expect(categories.some((c) => c.zones[1].matches.some((m) => m.isWalkover))).toBe(true)
      // Un empate de zona sin definir y otro que ya resolvió el organizador.
      const [undefinedTie, ...others] = categories.filter((c) => c.zones[0].pendingTie)
      expect(others).toEqual([])
      expect([undefinedTie.knockout.semifinal1, undefinedTie.knockout.semifinal2].flatMap((m) => [m.participantAId, m.participantBId])).toEqual(
        Array(4).fill(undefined),
      )
      const resolved = await readCategoryTieChoices("master_category_id", categories[categories.indexOf(undefinedTie) + 1].id)
      expect(resolved).toHaveLength(1)
    }
  })

  it("vacio: sin torneos, ranking ni Master", async () => {
    use("vacio")
    expect(await getCircuitoEditions()).toEqual([])
    expect((await getAnnualCircuitRanking(2027, "caballeros-segunda-single")).entries).toEqual([])
    expect(await getCurrentFinalMasterEdition()).toBeNull()
  })

  it("ranking: puntos del año en curso y del anterior, con más de 8 jugadores", async () => {
    use("en-juego", "2027-01-15")
    // En enero solo suma el torneo en juego; el año anterior está completo.
    expect((await getAnnualCircuitRanking(2027, "caballeros-segunda-single")).entries.length).toBeGreaterThan(0)
    const previous = await getAnnualCircuitRanking(2026, "caballeros-segunda-single")
    expect(previous.entries.length).toBeGreaterThan(8)
    expect(previous.tournaments.length).toBeGreaterThan(6)
    expect(previous.entries[0].points).toBeGreaterThan(previous.entries[8].points)
  })
})

describe("coherencia de los datos", () => {
  it.each(Object.keys(FIXTURE_SCENARIOS) as FixtureScenario[])("%s: cuadros como los deja el panel", async (scenario) => {
    use(scenario)
    const stale: string[] = []
    for (const edition of (await getCircuitoEditions()).filter((e) => e.year === 2027)) {
      for (const { category, participants, matches } of await categoriesOf(edition.id)) {
        if (matches.length === 0) continue
        const state = repechajeSyncState(
          selectDrawRule(category.draw_size!, CIRCUITO_FORMAT_SPEC)!.format,
          participants.map((p) => ({ id: p.id, seed: p.seed })),
          matches.map(toSlot),
          toConfirmIds(participants),
          CIRCUITO_FORMAT_SPEC,
        )
        if (state !== "up_to_date") stale.push(`${edition.slug}/${category.slug}: ${state}`)
        for (const m of matches.filter((x) => x.winner_id)) {
          expect([m.participant_a_id, m.participant_b_id]).toContain(m.winner_id)
          expect(m.score).toBeTruthy()
        }
      }
    }
    expect(stale).toEqual([])
  })

  it("son siempre los mismos, con ids uuid únicos", () => {
    const now = new Date("2027-06-10T15:00:00Z")
    const tables = buildFixtureTables("en-juego", now)
    expect(buildFixtureTables("en-juego", now)).toEqual(tables)
    const ids = Object.values(tables).flatMap((rows) => rows.map((r) => r.id))
    expect(new Set(ids).size).toBe(ids.length)
    expect(isUuid(ids[0])).toBe(true)
  })

  it("americanos: los mismos torneos que en-juego, más americanos en cada estado; los demás escenarios no tienen", () => {
    const now = new Date("2027-06-10T15:00:00Z")
    const { circuito_americanos, circuito_americano_categories, circuito_americano_results, ...rest } = buildFixtureTables("americanos", now)
    expect({ ...rest, circuito_americanos: [], circuito_americano_categories: [], circuito_americano_results: [] }).toEqual(
      buildFixtureTables("en-juego", now),
    )
    const state = (a: FixtureRow) => (a.registration_open ? "abierta" : `${a.status}`)
    expect(new Set(circuito_americanos.map(state))).toEqual(new Set(["finished", "upcoming", "abierta"]))
    expect(new Set(circuito_americanos.map((a) => a.kind))).toEqual(new Set(["single", "doble", "mixto", "aniversario"]))
    // Un jugador, una sola vez por categoría, como exige la base.
    const keys = circuito_americano_results.map((r) => `${r.category_id}:${r.player_id}`)
    expect(new Set(keys).size).toBe(keys.length)
    expect(circuito_americano_categories.length).toBeGreaterThan(0)
  })

  it("personas inventadas y distintas, y nadie dos veces en la misma categoría", () => {
    expect(new Set(FIXTURE_PLAYER_NAMES).size).toBe(FIXTURE_PLAYER_NAMES.length)
    // Las mismas 18 del sitio, en el mismo orden.
    expect(FIXTURE_CATEGORIES.map(({ name, slug, type }) => ({ name, slug, type }))).toEqual(CIRCUITO_CATEGORIES_2027)
    for (const { slug, type, entrants } of FIXTURE_CATEGORIES) {
      const people = entrants.flat()
      expect(new Set(people).size, slug).toBe(people.length)
      expect(people.every((i) => FIXTURE_PLAYER_NAMES[i]), slug).toBe(true)
      expect(entrants.every((e) => e.length === (type === "single" ? 1 : 2)), slug).toBe(true)
    }
  })
})

describe("páginas", () => {
  it("el layout y todas las categorías del torneo en juego se renderizan con el modo activo", async () => {
    use("en-juego")
    expect(await CircuitoLayout({ children: null })).toBeTruthy()
    const [edition] = await activeEditions()
    for (const category of await getCircuitoCategoriesForEdition(edition.id)) {
      if (!category.draw_size) continue
      const params = Promise.resolve({ edition: edition.slug, categoria: category.slug })
      expect(await CategoriaPage({ params }), category.slug).toBeTruthy()
    }
  })

  // En enero, el otro torneo en juego es del año anterior.
  it.each(["2027-06-10", "2027-01-15"])("la entrada va directo al único torneo en juego (%s)", async (date) => {
    use("en-juego", date)
    const url = `/circuito-del-parque/torneos/circuito-${date.slice(0, 7)};307`
    await expect(CircuitoPage()).rejects.toMatchObject({ digest: expect.stringContaining(url) })
  })

  it.each([
    ["varios-en-juego", 2],
    ["tres-en-juego", 3],
    ["master-en-juego", 2],
  ] as const)("%s: la entrada es la página de torneos, con los %i arriba", async (scenario, count) => {
    use(scenario)
    await expect(CircuitoPage()).rejects.toMatchObject({
      digest: expect.stringContaining(";/circuito-del-parque/torneos;307"),
    })
    const html = renderToStaticMarkup(await TorneosPage())
    expect(html.match(/Ver torneo/g)).toHaveLength(count)
    expect(html.indexOf("Ver torneo")).toBeLessThan(html.indexOf("El resto del año"))
  })

  it("sin torneo en juego: el próximo y los campeones del último, común o Master", async () => {
    use("sin-torneo")
    const june = renderToStaticMarkup(await CircuitoPage())
    expect(june).toMatch(/<h1[^>]*><span>Halle<\/span>/)
    expect(june).toContain("Próximo torneo")
    expect(june).toContain("Últimos campeones")
    expect(june).toContain("/circuito-del-parque/torneos/circuito-2027-05/")

    // En enero, el último del año anterior es el Final Master.
    use("proximo-con-inscripcion", "2027-01-15")
    const january = renderToStaticMarkup(await CircuitoPage())
    expect(january).toContain("Inscripción abierta")
    expect(january).toContain("/circuito-del-parque/especiales/final-master-2026/categorias/")
  })

  it.each(["2026-12-29", "2027-06-10", "2028-01-05"])("vacio (%s): la entrada y la página de torneos no se rompen", async (date) => {
    use("vacio", date)
    expect(renderToStaticMarkup(await CircuitoPage())).not.toContain("Últimos campeones")
    expect(renderToStaticMarkup(await TorneosPage())).toContain(`<span>${date.slice(0, 4)}</span>`)
  })

  it.each(Object.keys(FIXTURE_SCENARIOS) as FixtureScenario[])("%s: la landing de cada torneo se renderiza", async (scenario) => {
    use(scenario)
    for (const { slug } of await getCircuitoEditions()) {
      const page = await TorneoPage({ params: Promise.resolve({ edition: slug }) })
      expect(renderToStaticMarkup(page), slug).toContain('id="t-cuadros"')
    }
  })

  describe("Ranking y Carrera", () => {
    const html = async (params: Record<string, string>) =>
      renderToStaticMarkup(await RankingPage({ searchParams: Promise.resolve(params) }))
    const CUT = "Los 8 primeros clasifican al Final Master"
    const categoria = "caballeros-segunda-single"

    it("dos pestañas con el mismo diseño; el corte de los 8, solo en la Carrera", async () => {
      use("en-juego")
      const ranking = await html({ categoria })
      const carrera = await html({ categoria, tabla: "carrera" })
      expect(ranking).toMatch(/<h1[^>]*><span>Ranking<\/span> <span>2027/)
      expect(carrera).toMatch(/<h1[^>]*><span>Carrera<\/span> <span>2027/)
      expect(ranking).not.toContain(CUT)
      expect(carrera).toContain(CUT)
      for (const page of [ranking, carrera]) {
        expect(page.match(/data-banda="top"/g)).toHaveLength(7)
        expect(page).toContain('data-banda="rest"')
        expect(page).toContain("Single Caballeros Segunda</h2>")
        // Cambiar de pestaña conserva la categoría.
        expect(page).toContain(`href="/circuito-del-parque/ranking?tabla=carrera&amp;categoria=${categoria}"`)
      }
    })

    it("un año anterior abre su Carrera, y los slugs de 2026 siguen valiendo", async () => {
      use("en-juego", "2027-01-15")
      expect(await html({ anio: "2026", categoria })).toMatch(/<h1[^>]*><span>Carrera<\/span> <span>2026/)
      expect(await html({ categoria: "caballeros-mas50-single" })).toContain("Single Caballeros +50 Primera</h2>")
    })

    it("en enero están las categorías que solo sumaron el año anterior; su Carrera arranca vacía", async () => {
      use("en-juego", "2027-01-15")
      const page = await html({ categoria: "damas-segunda-single" })
      expect(page).toContain("Single Damas Segunda</h2>")
      expect(page).toContain("cdp-k-fila")
      expect(await html({ categoria: "damas-segunda-single", tabla: "carrera" })).toContain("Nadie sumó puntos todavía en 2027.")
    })

    it("sin datos: estado vacío, sin selector", async () => {
      use("vacio")
      const page = await html({})
      expect(page).toContain("Nadie sumó puntos en los últimos 12 meses.")
      expect(page).not.toContain("<select")
    })
  })

  it("la home muestra el Circuito de ejemplo y la Liga e Interparque sin datos", async () => {
    use("en-juego")
    const board = await getEnJuego()
    expect(board.circuito.length).toBeGreaterThan(0)
    expect(board.liga).toBeNull()
  })

  it("una persona de ejemplo tiene ficha e historial", async () => {
    use("en-juego")
    const found = await getPlayerBySlug("ejemplo-quebracho-tadeo")
    expect(found?.player.display_name).toBe("Quebracho Tadeo")
    const history = await getPlayerHistory(found!.player.id)
    expect(history.partidos.length).toBeGreaterThan(0)
  })

  it("perfiles: un retiro en el tercer set y una Liga con sus series y planteles", async () => {
    use("perfiles")
    const { player } = (await getPlayerBySlug("ejemplo-aguaribay-ciro"))!
    const retired = (await getPlayerHistory(player.id)).partidos.filter((p) => p.conRetiro)
    expect(retired.map((p) => p.marcador)).toEqual(["6-4 3-6 3-1"])
    const tournament = await getTournamentBySlug("ejemplo-liga-invierno-2026")
    const [category] = await getCategoriesForTournament(tournament!.id)
    const [first] = await getRoundsWithSeries(category.id)
    expect(first.series[0]).toMatchObject({ home_team: { name: "Los Talas" }, court_matches: [{ home_player_1: { display_name: "Aguaribay Ciro" } }] })
    expect((await getTeamsWithPlayersByCategory(category.id)).map((t) => t.players.length)).toEqual([2, 2, 2])
  })
})
