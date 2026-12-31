import { readdirSync, readFileSync } from "fs"
import { join } from "path"
import { beforeEach, describe, expect, it, vi } from "vitest"

// Renderizar una página del Circuito nunca escribe en la base: el cuadro y el
// repechaje se sincronizan solo desde las acciones del panel
// (app/actions/circuito.ts).

type Row = Record<string, unknown>
const state = vi.hoisted(() => ({
  tables: {} as Record<string, Record<string, unknown>[]>,
  writes: [] as string[],
  adminClients: 0,
  failMatches: false,
}))

const fakeClient = vi.hoisted(() => () => ({
  from(table: string) {
    const filters: Array<(r: Record<string, unknown>) => boolean> = []
    let single = false
    let patch: Record<string, unknown> | null = null
    const write = (op: string) => (p?: Record<string, unknown>) => {
      state.writes.push(`${op} ${table}`)
      if (op === "update") patch = p ?? null
      return q
    }
    const run = () => {
      if (state.failMatches && table === "circuito_matches") return { data: null, error: { message: "sin conexión" } }
      const rows = (state.tables[table] ?? []).filter((r) => filters.every((f) => f(r)))
      if (patch) rows.forEach((r) => Object.assign(r, patch))
      return { data: single ? (rows[0] ?? null) : rows, error: null }
    }
    const q: Record<string, unknown> = {
      select: () => q,
      order: () => q,
      range: () => q,
      limit: () => q,
      eq: (k: string, v: unknown) => (filters.push((r) => r[k] === v), q),
      in: (k: string, v: unknown[]) => (filters.push((r) => v.includes(r[k])), q),
      maybeSingle: () => ((single = true), q),
      insert: write("insert"),
      update: write("update"),
      upsert: write("upsert"),
      delete: write("delete"),
      then: (res: (v: unknown) => unknown) => Promise.resolve(run()).then(res),
    }
    return q
  },
}))

vi.mock("@/lib/supabase/public", () => ({ createPublicClient: fakeClient }))
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => {
    state.adminClients++
    return fakeClient()
  },
}))
const recalculateRanking = vi.hoisted(() => vi.fn(async () => {}))
vi.mock("@/lib/data/circuito/ranking", () => ({
  recalculateAndPersistCircuitRanking: recalculateRanking,
}))
// El Ranking tiene su propio test: circuito-ranking-render-boundary.test.ts.
vi.mock("@/lib/data/circuito/rankingPage", () => ({ getRankingCategoryCount: async () => 0 }))
vi.mock("@/lib/data/mid-master", () => ({ getMmEditions: async () => [], getMmCategoriesForPublic: async () => [] }))
vi.mock("@/lib/data/final-master", () => ({ getCurrentFinalMasterEdition: async () => null }))
const revalidatePath = vi.hoisted(() => vi.fn())
vi.mock("next/cache", () => ({ revalidatePath, unstable_cache: <T,>(read: T) => read }))
vi.mock("@/lib/auth/requireAdmin", () => ({ isRequestFromAdmin: async () => true }))

import { confirmCircuitoParticipantAction } from "@/app/actions/circuito"
import CircuitoTorneoCategoriaPage from "@/app/circuito-del-parque/torneos/[edition]/[categoria]/page"
import CircuitoInscripcionPage from "@/app/circuito-del-parque/inscripcion/[edition]/page"
import CircuitoInscripcionesPage from "@/app/circuito-del-parque/inscripcion/page"
import CircuitoPage from "@/app/circuito-del-parque/page"
import CircuitoTorneosPage from "@/app/circuito-del-parque/torneos/page"
import CircuitoTorneoPage from "@/app/circuito-del-parque/torneos/[edition]/page"
import { CIRCUITO_FORMAT_SPEC } from "@/lib/circuito/formatSpec"
import { generateBracket } from "@/lib/circuito/generateBracket"

// Un resultado cargado y nada más al día. Con 8 inscriptos, el repechaje está sin
// armar: justo el caso que antes hacía escribir a la página.
function outdatedCategory(size = 8) {
  const participants: (Row & { id: string; seed: number })[] = Array.from({ length: size }, (_, i) => ({
    id: `p${i + 1}`,
    category_id: "c1",
    seed: i + 1,
    player_id: `pl${i + 1}`,
    player_2_id: null,
    display_name: `Jugador ${i + 1}`,
  }))
  const matches: Row[] = generateBracket(participants, CIRCUITO_FORMAT_SPEC).rounds.flatMap((round, r) =>
    round.map((m, position) => ({
      id: `m${r + 1}-${position}`,
      category_id: "c1",
      bracket: "main",
      round_number: r + 1,
      position,
      zone: m.group,
      participant_a_id: m.participantA?.id ?? null,
      participant_b_id: m.participantB?.id ?? null,
      winner_id: null,
      score: null,
      is_walkover: false,
      status: "pending",
      scheduled_date: null,
    })),
  )
  Object.assign(matches[0], { winner_id: matches[0].participant_a_id, score: "6-0 6-0", status: "played" })
  state.tables = {
    circuito_editions: [{ id: "e1", slug: "marzo", name: "Marzo", month: 3, year: 2026, status: "active" }],
    circuito_categories: [{ id: "c1", edition_id: "e1", slug: "a", name: "A", type: "single", draw_size: size }],
    circuito_participants: participants,
    circuito_matches: matches,
    players: [{ id: "nuevo", display_name: "Jugador Nuevo" }],
  }
}

beforeEach(() => {
  state.writes = []
  state.adminClients = 0
  state.failMatches = false
  vi.clearAllMocks()
  outdatedCategory()
})

describe("render de las páginas del Circuito", () => {
  it("la página pública de categoría no escribe ni usa el service role, aunque el repechaje esté desactualizado", async () => {
    const before = structuredClone(state.tables)
    const element = await CircuitoTorneoCategoriaPage({
      params: Promise.resolve({ edition: "marzo", categoria: "a" }),
    })

    expect(element).toBeTruthy()
    expect(state.writes).toEqual([])
    expect(state.adminClients).toBe(0)
    expect(state.tables).toEqual(before)
  })

  it.each([4, 5, 6, 7])("la de una categoría por zonas (%i inscriptos) tampoco, aunque falte pasar a los clasificados", async (size) => {
    outdatedCategory(size)
    for (const m of state.tables.circuito_matches)
      if (m.round_number === 1) Object.assign(m, { winner_id: m.participant_a_id, score: "6-0 6-0", status: "played" })
    const before = structuredClone(state.tables)
    const element = await CircuitoTorneoCategoriaPage({
      params: Promise.resolve({ edition: "marzo", categoria: "a" }),
    })

    expect(element).toBeTruthy()
    expect(state.writes).toEqual([])
    expect(state.adminClients).toBe(0)
    expect(state.tables).toEqual(before)
  })

  it("la landing del torneo tampoco", async () => {
    const before = structuredClone(state.tables)
    expect(await CircuitoTorneoPage({ params: Promise.resolve({ edition: "marzo" }) })).toBeTruthy()
    expect(state.writes).toEqual([])
    expect(state.adminClients).toBe(0)
    expect(state.tables).toEqual(before)
  })

  it("la entrada y la página de torneos tampoco, con y sin torneo en juego", async () => {
    const before = structuredClone(state.tables)
    // Con uno en juego, la entrada redirige.
    await expect(CircuitoPage()).rejects.toMatchObject({ digest: expect.stringContaining("/circuito-del-parque/torneos/marzo") })
    expect(await CircuitoTorneosPage()).toBeTruthy()
    expect(state.tables).toEqual(before)

    Object.assign(state.tables.circuito_matches[0], { winner_id: null, score: null })
    expect(await CircuitoPage()).toBeTruthy()
    expect(await CircuitoTorneosPage()).toBeTruthy()
    expect(state.writes).toEqual([])
    expect(state.adminClients).toBe(0)
  })

  it("las de inscripción tampoco, con la inscripción abierta, cerrada o sin ninguna", async () => {
    const [edition] = state.tables.circuito_editions
    for (const registration_open of [true, false]) {
      edition.registration_open = registration_open
      const before = structuredClone(state.tables)
      expect(await CircuitoInscripcionPage({ params: Promise.resolve({ edition: "marzo" }) })).toBeTruthy()
      expect(await CircuitoInscripcionesPage()).toBeTruthy()
      expect(state.tables).toEqual(before)
    }
    expect(state.writes).toEqual([])
    expect(state.adminClients).toBe(0)
  })

  it("ninguna página ni layout del Circuito (público o panel) usa funciones que escriben el cuadro", () => {
    const WRITERS =
      /\b(createAdminClient|refreshRepechajeStructure|rebuildCircuitoRepechaje|ensureRepechajeStructure|syncCircuitoBracketSlots|syncSingleEliminationBracket|insertCircuitoBracket|generateAndPersistCircuitoBracket|regenerateCircuitoBracket|recalculateAndPersistCircuitRanking|saveMatchSchedules|createAmericano|setAmericanoCategories|saveAmericanoResults|setAmericanoPublished|setAmericanoRegistrationOpen|setAmericanoRegistrationClosesOn)\b/
    const files = ["app/circuito-del-parque", "app/panel-circuito"].flatMap((dir) =>
      readdirSync(join(process.cwd(), dir), { recursive: true, encoding: "utf-8" })
        .filter((f) => /\.tsx?$/.test(f))
        .map((f) => join(dir, f)),
    )
    expect(files.length).toBeGreaterThan(5)
    expect(files.filter((f) => WRITERS.test(readFileSync(join(process.cwd(), f), "utf-8")))).toEqual([])
  })
})

describe("confirmar un «A confirmar» cuando falla el repechaje", () => {
  it("si no puede leer los partidos para saber qué se borraría, no cambia nada", async () => {
    const pending = state.tables.circuito_participants[7]
    Object.assign(pending, { player_id: null, display_name: "A confirmar" })
    state.failMatches = true
    expect(await confirmCircuitoParticipantAction("p8", "nuevo", null, "marzo", "a")).toMatchObject({ ok: false })
    expect(pending.player_id).toBeNull()
  })

  it("avisa que el jugador quedó confirmado, recalcula el ranking y revalida igual", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    const pending = state.tables.circuito_participants[7]
    Object.assign(pending, { player_id: null, display_name: "A confirmar" })
    state.failMatches = true

    const result = await confirmCircuitoParticipantAction("p8", "nuevo", null, "marzo", "a", true)

    expect(result).toEqual({ ok: false, error: expect.stringContaining("quedó confirmado") })
    expect(pending.player_id).toBe("nuevo")
    expect(recalculateRanking).toHaveBeenCalledWith("c1")
    for (const path of ["", "/torneos", "/torneos/marzo", "/torneos/marzo/a", "/ranking", "/inscripcion"])
      expect(revalidatePath).toHaveBeenCalledWith(`/circuito-del-parque${path}`)
  })
})
