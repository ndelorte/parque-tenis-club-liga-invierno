import { beforeEach, describe, expect, it, vi } from "vitest"
import { CIRCUITO_CATEGORIES_2027 } from "@/lib/circuito/fixedCategories"
import { buildMasterCategoryPage } from "@/lib/circuito/masterView"
import { writableClient, type Db, type Row } from "@/lib/data/circuito/__tests__/writableDb"

const state = vi.hoisted(() => ({ db: {} as Record<string, Record<string, unknown>[]>, admin: true }))

vi.mock("next/cache", () => ({ revalidatePath: () => {}, unstable_cache: (f: unknown) => f }))
vi.mock("@/lib/auth/requireAdmin", () => ({ isRequestFromAdmin: async () => state.admin }))
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({}) }))
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => writableClient(state.db) }))
vi.mock("@/lib/supabase/public", () => ({ createPublicClient: () => writableClient(state.db) }))

import { createMasterEditionAction, drawFinalMasterCategoryAction, undoFinalMasterDrawAction } from "../final-master"
import {
  assignMmMatchParticipants,
  clearMmMatchResult,
  resolveKnockoutParticipants,
  resolveMasterZoneTieAction,
  updateMmMatchResult,
} from "../mid-master"
import { getMmCategoryForPublic } from "@/lib/data/mid-master"

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`
const CATEGORY = uuid(900)
const EDITION = uuid(901)
// a1, a2, a3 en la Zona A y b1, b2, b3 en la B.
const id = (name: string) => uuid((name[0] === "a" ? 10 : 20) + Number(name[1]))
const nameOf = (value: unknown) => {
  const n = Number(String(value).slice(-2))
  return value === null ? null : `${n < 20 ? "a" : "b"}${n % 10}`
}

const match = (key: string, zone: "A" | "B" | null, p1: string | null, p2: string | null, winner: string | null = null, score = "6-4 6-4"): Row => ({
  id: key,
  category_id: CATEGORY,
  group_id: zone && `g${zone}`,
  phase: zone ? "group" : key === "f" ? "final" : "semifinal",
  participant_1_id: p1 && id(p1),
  participant_2_id: p2 && id(p2),
  winner_participant_id: winner && id(winner),
  score: winner && (winner === p1 ? score : score.split(" ").map((s) => s.split("-").reverse().join("-")).join(" ")),
  status: winner ? "played" : "pending",
  is_walkover: false,
})

/** Zona A con un empate de tres; Zona B: b1 y b2. Semifinales y final sin asignar. */
function load(year = 2027, over: Row[] = []): Db {
  const base = [
    match("a12", "A", "a1", "a2", "a1"),
    match("a13", "A", "a1", "a3", "a3"),
    match("a23", "A", "a2", "a3", "a2"),
    match("b12", "B", "b1", "b2", "b1"),
    match("b13", "B", "b1", "b3", "b1"),
    match("b23", "B", "b2", "b3", "b2"),
    match("s1", null, null, null),
    match("s2", null, null, null),
    match("f", null, null, null),
  ]
  state.db = {
    mid_master_editions: [{ id: EDITION, slug: `mid-master-${year}`, year, status: "active" }],
    mid_master_categories: [{ id: CATEGORY, edition_id: EDITION, slug: "damas-primera-single", name: "Single Damas Primera", type: "single" }],
    mid_master_groups: [
      { id: "gA", category_id: CATEGORY, name: "A", display_order: 1 },
      { id: "gB", category_id: CATEGORY, name: "B", display_order: 2 },
    ],
    mid_master_participants: ["a1", "a2", "a3", "b1", "b2", "b3"].map((p) => ({
      id: id(p), category_id: CATEGORY, name: p.toUpperCase(), group_name: p[0].toUpperCase(),
    })),
    mid_master_matches: base.map((m) => ({ ...(over.find((o) => o.id === m.id) ?? m) })),
    circuito_zone_tie_choices: [],
  }
  return state.db
}
const row = (key: string) => state.db.mid_master_matches.find((m) => m.id === key)!
const sides = (key: string) => [nameOf(row(key).participant_1_id), nameOf(row(key).participant_2_id)]
const choose = (first: string, second: string, confirmed = false) =>
  resolveMasterZoneTieAction(CATEGORY, { tiedIds: ["a1", "a2", "a3"].map(id), pickedIds: [id(first), id(second)] }, confirmed)

beforeEach(() => {
  state.admin = true
  vi.spyOn(console, "error").mockImplementation(() => {})
})

describe("empate de zona en un Master de 2027 (S5)", () => {
  it("mientras está a definir no se asigna ningún semifinalista", async () => {
    load()
    expect(await resolveKnockoutParticipants(CATEGORY)).toMatchObject({ ok: false, error: expect.stringContaining("empate en la Zona A") })
    expect(await assignMmMatchParticipants("s1", id("a1"), id("b2"))).toMatchObject({ ok: false, error: expect.stringContaining("empate en la Zona A") })
    expect([sides("s1"), sides("s2")]).toEqual([[null, null], [null, null]])
    const page = await getMmCategoryForPublic({ id: EDITION, year: 2027 }, "damas-primera-single")
    expect(page!.zones[0].pendingTie).toHaveLength(3)
  })

  it("con un marcador que no se puede contar, la página no dice quién va primero", async () => {
    load(2027, [match("a12", "A", "a1", "a2", "a1", "6-5 6-4")])
    expect(await resolveKnockoutParticipants(CATEGORY)).toMatchObject({ ok: false, error: expect.stringContaining("Zona A") })
    const category = await getMmCategoryForPublic({ id: EDITION, year: 2027 }, "damas-primera-single")
    const { main, round } = buildMasterCategoryPage({ name: "Mid Master", year: 2027, status: "active" }, category!, null)
    expect(round).toBe("Zonas")
    expect(main).toMatchObject({ zones: [{ leader: null, cut: null }, { leader: "closed" }] })
    expect(main.kind === "zones" && main.zones[0].rows.map((r) => r.position)).toEqual([null, null, null])
  })

  it("al elegir se guarda y se ocupan sus lugares; el botón completa el resto", async () => {
    load()
    expect(await choose("a3", "a1")).toEqual({ ok: true })
    expect(state.db.circuito_zone_tie_choices).toMatchObject([
      { master_category_id: CATEGORY, zone: "A", picked_ids: [id("a3"), id("a1")] },
    ])
    expect([sides("s1"), sides("s2")]).toEqual([["a3", "b2"], ["b1", "a1"]])
    const page = await getMmCategoryForPublic({ id: EDITION, year: 2027 }, "damas-primera-single")
    expect(page!.zones[0].pendingTie).toBeUndefined()
    expect(page!.zones[0].standings.map((r) => nameOf(r.participantId))).toEqual(["a3", "a1", "a2"])
  })

  it("cambiar la elección con una semifinal jugada avisa y recién borra al confirmar", async () => {
    load()
    await choose("a3", "a1")
    await updateMmMatchResult("s1", "6-2 6-2", false)
    const before = structuredClone(state.db)
    expect(await choose("a2", "a1")).toMatchObject({ ok: false, lostResults: ["Semifinal 1: A3 y B2, 6-2 6-2"] })
    expect(state.db).toEqual(before)
    expect(await choose("a2", "a1", true)).toEqual({ ok: true })
    expect(sides("s1")).toEqual(["a2", "b2"])
    expect(row("s1")).toMatchObject({ score: null, winner_participant_id: null, status: "pending" })
  })

  it("valida admin, datos y que el empate siga siendo ese", async () => {
    load()
    state.admin = false
    expect(await choose("a1", "a2")).toEqual({ ok: false, error: "No autorizado." })
    state.admin = true
    expect(await resolveMasterZoneTieAction("x", { tiedIds: [], pickedIds: [] })).toMatchObject({ ok: false })
    expect(await resolveMasterZoneTieAction(CATEGORY, { tiedIds: ["a1", "a2", "b1"].map(id), pickedIds: [id("a1"), id("a2")] })).toMatchObject({ ok: false })
    expect(state.db.circuito_zone_tie_choices).toEqual([])
    load(2026)
    expect(await choose("a1", "a2")).toMatchObject({ ok: false })
  })

  it("sin la migración 033 avisa y no cambia nada", async () => {
    load()
    delete state.db.circuito_zone_tie_choices
    const before = structuredClone(state.db)
    expect(await choose("a1", "a2")).toMatchObject({ ok: false, error: expect.stringContaining("033") })
    expect(state.db).toEqual(before)
  })
})

describe("cambiar un resultado de zona en un Master de 2027", () => {
  // La Zona A con a1 primero y a2 segundo, y las semifinales asignadas.
  const clear = [match("a13", "A", "a1", "a3", "a1"), match("s1", null, "a1", "b2"), match("s2", null, "b1", "a2")]

  it("si deja un empate, vacía los lugares de esa zona y respeta los de la otra", async () => {
    load(2027, clear)
    expect(await updateMmMatchResult("a13", "4-6 4-6", false)).toEqual({ ok: true })
    expect([sides("s1"), sides("s2")]).toEqual([[null, "b2"], ["b1", null]])
  })

  it("con la semifinal jugada, avisa antes; borrar el resultado también", async () => {
    load(2027, [clear[0], match("s1", null, "a1", "b2", "b2"), clear[2]])
    expect(await updateMmMatchResult("a13", "4-6 4-6", false)).toMatchObject({ ok: false, lostResults: ["Semifinal 1: A1 y B2, 4-6 4-6"] })
    expect(row("a13").score).toBe("6-4 6-4")
    expect(await clearMmMatchResult("a13")).toMatchObject({ ok: false, lostResults: [expect.any(String)] })
    expect(await clearMmMatchResult("a13", true)).toEqual({ ok: true })
    expect([row("a13").score, row("s1").score, sides("s1")]).toEqual([null, null, [null, "b2"]])
  })

  it("si pasan los mismos, no toca las semifinales", async () => {
    load(2027, [clear[0], match("s1", null, "a1", "b2", "b2"), clear[2]])
    expect(await updateMmMatchResult("a13", "6-0 6-0", false)).toEqual({ ok: true })
    expect(row("s1").score).toBe("4-6 4-6")
  })

  it("el botón pide las zonas terminadas", async () => {
    load(2027, [match("a13", "A", "a1", "a3")])
    expect(await resolveKnockoutParticipants(CATEGORY)).toMatchObject({ ok: false, error: expect.stringContaining("Faltan partidos de la Zona A") })
  })

  it("con las dos zonas definidas, asigna el cruce", async () => {
    load(2027, [clear[0]])
    expect(await resolveKnockoutParticipants(CATEGORY)).toEqual({ ok: true })
    expect([sides("s1"), sides("s2")]).toEqual([["a1", "b2"], ["b1", "a2"]])
  })
})

describe("Master de 2026: como siempre", () => {
  it("asigna por la tabla de siempre aunque haya un empate de tres, y no mira migraciones nuevas", async () => {
    load(2026)
    delete state.db.circuito_zone_tie_choices
    expect(await resolveKnockoutParticipants(CATEGORY)).toEqual({ ok: true })
    expect([sides("s1"), sides("s2")]).toEqual([["a1", "b2"], ["b1", "a2"]])
  })

  it("cambiar una zona no toca una semifinal jugada", async () => {
    load(2026, [match("a13", "A", "a1", "a3", "a1"), match("s1", null, "a1", "b2", "b2")])
    expect(await updateMmMatchResult("a13", "4-6 4-6", false)).toEqual({ ok: true })
    expect(sides("s1")).toEqual(["a1", "b2"])
    expect(row("s1").score).toBe("4-6 4-6")
  })
})

it("deshacer los cuadros borra lo elegido en los empates", async () => {
  load()
  state.db.circuito_zone_tie_choices = [{ id: "t", master_category_id: CATEGORY }, { id: "u", master_category_id: "otra" }]
  state.db.mid_master_matches = []
  expect(await undoFinalMasterDrawAction(CATEGORY)).toEqual({ ok: true })
  expect(state.db.circuito_zone_tie_choices.map((r) => r.id)).toEqual(["u"])
})

it("deshacer o volver a armar los cuadros avisa antes de borrar partidos programados (H2)", async () => {
  load()
  state.db.mid_master_matches = [{ ...match("f", null, null, null), scheduled_date: "2027-12-04", scheduled_time: "16:00:00" }]
  const before = structuredClone(state.db)
  for (const action of [undoFinalMasterDrawAction, drawFinalMasterCategoryAction]) {
    expect(await action(CATEGORY)).toMatchObject({ ok: false, lostSchedule: ["Sábado 4 de diciembre, 16:00 h"] })
    expect(state.db).toEqual(before)
  }
  expect(await undoFinalMasterDrawAction(CATEGORY, true)).toEqual({ ok: true })
  expect(state.db.mid_master_matches).toEqual([])
})

describe("crear los Master de 2027 (S8)", () => {
  const ALL = CIRCUITO_CATEGORIES_2027.map((c) => c.slug)
  function season(played: string[], year = 2027) {
    state.db = {
      circuito_categories: CIRCUITO_CATEGORIES_2027.map((c) => ({ ...c, id: c.slug, "circuito_editions.year": year })),
      circuito_matches: ALL.map((slug) => ({ id: `m-${slug}`, category_id: slug, winner_id: played.includes(slug) ? "x" : null })),
      mid_master_editions: [],
      mid_master_categories: [],
      mid_master_groups: [],
    }
  }
  const slugs = () => state.db.mid_master_categories.toSorted((a, b) => Number(a.display_order) - Number(b.display_order)).map((c) => c.slug)

  it.each([
    ["final", "Final Master"],
    ["mid", "Mid Master"],
  ] as const)("%s: con las 18 jugadas crea el borrador con las 18 y sus dos zonas", async (kind, name) => {
    season(ALL)
    expect(await createMasterEditionAction(kind, 2027)).toEqual({ ok: true })
    expect(state.db.mid_master_editions).toMatchObject([{ slug: `${kind}-master-2027`, name, year: 2027, status: "upcoming" }])
    expect(slugs()).toEqual(ALL)
    expect(state.db.mid_master_groups).toHaveLength(36)
  })

  it("solo las que tienen un resultado, y al repetirla agrega las que se jugaron después", async () => {
    season([ALL[0], ALL[9]])
    await createMasterEditionAction("final", 2027)
    expect(slugs()).toEqual([ALL[0], ALL[9]])
    state.db.circuito_matches.find((m) => m.category_id === ALL[4])!.winner_id = "x"
    expect(await createMasterEditionAction("final", 2027)).toEqual({ ok: true })
    expect(state.db.mid_master_editions).toHaveLength(1)
    expect(slugs()).toEqual([ALL[0], ALL[4], ALL[9]])
  })

  it("sin categorías jugadas, o sin poder leerlas, no crea nada", async () => {
    season([])
    expect(await createMasterEditionAction("final", 2027)).toMatchObject({ ok: false, error: expect.stringContaining("con resultados en 2027") })
    season(ALL)
    delete state.db.circuito_matches
    expect(await createMasterEditionAction("final", 2027)).toMatchObject({ ok: false })
    expect(state.db.mid_master_editions).toEqual([])
  })

  it("el Final Master 2026 sigue con sus 10 y el Mid Master no se crea antes de 2027", async () => {
    season([])
    expect(await createMasterEditionAction("final", 2026)).toEqual({ ok: true })
    expect(slugs()).toHaveLength(10)
    expect(await createMasterEditionAction("mid", 2026)).toMatchObject({ ok: false })
    state.admin = false
    expect(await createMasterEditionAction("final", 2027)).toEqual({ ok: false, error: "No autorizado." })
  })
})
