import { beforeEach, describe, expect, it, vi } from "vitest"
import type { SupabaseClient } from "@supabase/supabase-js"

vi.mock("@/lib/data/circuito/ranking", () => ({ mergeRankingPoints: vi.fn(async () => 0) }))

import { REGISTRATION_ENTRIES_TABLE } from "@/lib/circuito/registration/types"
import { mergeRankingPoints } from "@/lib/data/circuito/ranking"
import { mergePlayers } from "../mergePlayers"

type Row = Record<string, unknown>
type DbError = { code: string; message: string }

const KEEP = "11111111-1111-4111-8111-111111111111"
const DROP = "22222222-2222-4222-8222-222222222222"
const OLD = "33333333-3333-4333-8333-333333333333"

let data: Record<string, Row[]>
let writes: string[]
let missing024: boolean
let missing035: boolean
let missing036: boolean

// Supabase en memoria mínimo: select / update / delete / upsert con eq, in y or (sin páginas ni orden).
function table(name: string) {
  const filters: Array<(r: Row) => boolean> = []
  let columns: string[] = []
  let op: "select" | "update" | "delete" | "upsert" = "select"
  let values: Row = {}
  let conflictKey = ""

  const run = (): { data: Row[] | null; error: DbError | null } => {
    if (missing024) {
      if (name === "player_redirects") return { data: null, error: { code: "PGRST205", message: "no table" } }
      if (name === "interparque_players" && columns.includes("player_id")) {
        return { data: null, error: { code: "42703", message: "no column" } }
      }
    }
    if (missing035 && name.startsWith("circuito_americano")) return { data: null, error: { code: "PGRST205", message: "no table" } }
    if (missing036 && name === REGISTRATION_ENTRIES_TABLE) return { data: null, error: { code: "42703", message: "no column" } }
    const rows = (data[name] ??= [])
    const hit = rows.filter((r) => filters.every((f) => f(r)))
    if (op !== "select") writes.push(`${op} ${name}`)
    if (op === "update") hit.forEach((r) => Object.assign(r, values))
    if (op === "delete") data[name] = rows.filter((r) => !hit.includes(r))
    if (op === "upsert") {
      const existing = rows.find((r) => r[conflictKey] === values[conflictKey])
      if (existing) Object.assign(existing, values)
      else rows.push({ ...values })
    }
    return { data: hit.map((r) => ({ ...r })), error: null }
  }

  const q = {
    select: () => q,
    order: () => q,
    range: () => q,
    update: (v: Row) => ((op = "update"), (values = v), (columns = [...columns, ...Object.keys(v)]), q),
    upsert: (v: Row, { onConflict }: { onConflict: string }) => ((op = "upsert"), (values = v), (conflictKey = onConflict), q),
    delete: () => ((op = "delete"), q),
    eq: (k: string, v: unknown) => (columns.push(k), filters.push((r) => r[k] === v), q),
    in: (k: string, v: unknown[]) => (filters.push((r) => v.includes(r[k])), q),
    or: (expr: string) => {
      const conds = expr.split(",").map((c) => c.split(".eq."))
      filters.push((r) => conds.some(([k, v]) => r[k] === v))
      return q
    },
    then: (res: (v: ReturnType<typeof run>) => unknown, rej?: (e: unknown) => unknown) =>
      Promise.resolve().then(run).then(res, rej),
  }
  return q
}

const db = { from: table } as unknown as SupabaseClient
const merge = () => mergePlayers(db, KEEP, DROP)

beforeEach(() => {
  writes = []
  missing024 = false
  missing035 = false
  missing036 = false
  vi.mocked(mergeRankingPoints).mockClear()
  data = {
    players: [
      { id: KEEP, display_name: "Pérez Juan", slug: "perez-juan", active: true },
      { id: DROP, display_name: "Juan Pérez", slug: "juan-perez", active: true },
    ],
    player_private: [],
    liga_registration_players: [
      { id: "r1", resolved_player_id: DROP },
      { id: "r2", resolved_player_id: KEEP },
    ],
    interparque_players: [{ id: "i1", player_id: DROP }],
    player_redirects: [{ old_player_id: OLD, new_player_id: DROP, old_slug: "perez-j" }],
  }
})

describe("mergePlayers: ficha que queda", () => {
  it("si está inactiva, rechaza antes de escribir nada", async () => {
    data.players[0].active = false
    await expect(merge()).rejects.toThrow(/está inactiva/)
    expect(writes).toEqual([])
    expect(mergeRankingPoints).not.toHaveBeenCalled()
  })

  it("si ya fue unificada con otra, rechaza antes de escribir nada", async () => {
    data.player_redirects = [{ old_player_id: KEEP, new_player_id: DROP, old_slug: "perez-juan" }]
    await expect(merge()).rejects.toThrow(/ya fue unificada/)
    expect(writes).toEqual([])
    expect(mergeRankingPoints).not.toHaveBeenCalled()
  })
})

describe("mergePlayers: DNI", () => {
  it("si las dos fichas tienen DNI distinto, rechaza antes de escribir nada", async () => {
    data.player_private = [
      { player_id: KEEP, dni: "11111111" },
      { player_id: DROP, dni: "22222222" },
    ]
    await expect(merge()).rejects.toThrow(/DNI distintos/)
    expect(writes).toEqual([])
    expect(mergeRankingPoints).not.toHaveBeenCalled()
  })

  it("si solo la ficha que se va tiene DNI, pasa a la que queda", async () => {
    data.player_private = [{ player_id: DROP, dni: "22222222" }]
    await expect(merge()).resolves.toMatchObject({ playerPrivate: 1 })
    expect(data.player_private).toEqual([{ player_id: KEEP, dni: "22222222" }])
  })

  it("si solo la que queda tiene DNI, no se toca", async () => {
    data.player_private = [{ player_id: KEEP, dni: "11111111" }]
    await expect(merge()).resolves.toMatchObject({ playerPrivate: 0 })
    expect(writes).not.toContain("update player_private")
  })
})

describe("mergePlayers: vínculos y redirección", () => {
  it("mueve las inscripciones de la Liga y el vínculo de Interparque", async () => {
    await expect(merge()).resolves.toMatchObject({ ligaRegistrationPlayers: 1, interparquePlayers: 1 })
    expect(data.liga_registration_players.map((r) => r.resolved_player_id)).toEqual([KEEP, KEEP])
    expect(data.interparque_players[0].player_id).toBe(KEEP)
  })

  it("las dos fichas en la misma edición de Interparque: rechaza antes de escribir nada", async () => {
    data.interparque_players = [{ id: "i1", edition_id: "e", player_id: DROP }, { id: "i2", edition_id: "e", player_id: KEEP }]
    await expect(merge()).rejects.toThrow(/misma edición de Interparque/)
    expect(writes).toEqual([])
    expect(mergeRankingPoints).not.toHaveBeenCalled()
  })

  it("registra la redirección con el slug viejo y no deja cadenas", async () => {
    await expect(merge()).resolves.toMatchObject({ redirectRecorded: true, redirectsRepointed: 1 })
    expect(data.player_redirects).toEqual([
      { old_player_id: OLD, new_player_id: KEEP, old_slug: "perez-j" },
      { old_player_id: DROP, new_player_id: KEEP, old_slug: "juan-perez" },
    ])
  })

  it("se puede volver a correr sin cambiar el resultado", async () => {
    data.player_private = [{ player_id: DROP, dni: "22222222" }]
    await merge()
    const snapshot = structuredClone(data)
    await expect(merge()).resolves.toMatchObject({ playerPrivate: 0, ligaRegistrationPlayers: 0, interparquePlayers: 0 })
    expect(data).toEqual(snapshot)
  })

  it("sin la migración 024 unifica igual y el resumen lo informa", async () => {
    missing024 = true
    await expect(merge()).resolves.toMatchObject({
      interparquePlayers: 0,
      redirectRecorded: false,
      redirectsRepointed: 0,
      ligaRegistrationPlayers: 1,
    })
    expect(data.players[1].active).toBe(false)
  })
})

describe("mergePlayers: fuera de una Carrera del Circuito", () => {
  const exclusion = (id: string, player_id: string, category_slug = "segunda") => ({ id, player_id, category_slug, year: 2027 })
  const left = () => data.circuito_race_exclusions.map((r) => [r.player_id, r.category_slug])

  it("la exclusión pasa a la ficha que queda", async () => {
    data.circuito_race_exclusions = [exclusion("x1", DROP), exclusion("x2", OLD)]
    expect((await merge()).raceExclusions).toBe(1)
    expect(left()).toEqual([[KEEP, "segunda"], [OLD, "segunda"]])
  })

  it("si las dos estaban afuera de la misma, queda una sola", async () => {
    data.circuito_race_exclusions = [exclusion("x1", DROP), exclusion("x2", KEEP), exclusion("x3", DROP, "tercera")]
    await merge()
    expect(left().sort()).toEqual([[KEEP, "segunda"], [KEEP, "tercera"]])
  })
})

describe("mergePlayers: americanos del Circuito", () => {
  const result = (id: string, player_id: string, category_id = "c1") => ({ id, player_id, category_id, step: "champion" })

  it("los resultados pasan a la ficha que queda", async () => {
    data.circuito_americano_results = [result("a1", DROP), result("a2", OLD), result("a3", KEEP, "c2")]
    expect((await merge()).americanoResults).toBe(1)
    expect(data.circuito_americano_results.map((r) => r.player_id)).toEqual([KEEP, OLD, KEEP])
    expect((await merge()).americanoResults).toBe(0)
  })

  it("si las dos fichas están en la misma categoría, rechaza antes de escribir nada", async () => {
    data.circuito_americano_results = [result("a1", DROP), result("a2", KEEP)]
    await expect(merge()).rejects.toThrow(/misma categoría de un americano/)
    expect(writes).toEqual([])
    expect(mergeRankingPoints).not.toHaveBeenCalled()
  })

  it("sin la migración 035 unifica igual", async () => {
    missing035 = true
    expect((await merge()).americanoResults).toBe(0)
    expect(data.players[1].active).toBe(false)
  })
})

describe("mergePlayers: inscripciones a americanos", () => {
  it("mueve las dos columnas de fichas, sin tocar las inscripciones ajenas", async () => {
    data[REGISTRATION_ENTRIES_TABLE] = [
      { id: "a", player_id: DROP, player_2_id: OLD },
      { id: "b", player_id: OLD, player_2_id: DROP },
      { id: "c", player_id: KEEP, player_2_id: null },
      { id: "d", player_id: null, player_2_id: null },
    ]
    await expect(merge()).resolves.toMatchObject({ americanoRegistrations: 2 })
    expect(data[REGISTRATION_ENTRIES_TABLE].map((r) => [r.player_id, r.player_2_id])).toEqual([
      [KEEP, OLD], [OLD, KEEP], [KEEP, null], [null, null],
    ])
  })

  it("si las dos fichas son una pareja, rechaza antes de escribir nada", async () => {
    data[REGISTRATION_ENTRIES_TABLE] = [{ id: "a", player_id: KEEP, player_2_id: DROP }]
    await expect(merge()).rejects.toThrow(/inscriptas como pareja en un americano/)
    expect(writes).toEqual([])
    expect(mergeRankingPoints).not.toHaveBeenCalled()
  })

  it("sin la migración 036 unifica igual", async () => {
    missing036 = true
    expect((await merge()).americanoRegistrations).toBe(0)
    expect(data.players[1].active).toBe(false)
  })
})

describe("mergePlayers: sorteos del Circuito", () => {
  it("el puesto y las elecciones con las que se sorteó pasan a la ficha que queda", async () => {
    data.circuito_draw_rankings = [
      { category_id: "c1", positions: { [KEEP]: 9, [DROP]: 2, [OLD]: 2 }, choices: [{ picked: [DROP], among: [DROP, OLD] }] },
      { category_id: "c2", positions: { [OLD]: 1 }, choices: [] },
    ]
    await merge()
    expect(data.circuito_draw_rankings).toEqual([
      { category_id: "c1", positions: { [KEEP]: 2, [OLD]: 2 }, choices: [{ picked: [KEEP], among: [KEEP, OLD] }] },
      { category_id: "c2", positions: { [OLD]: 1 }, choices: [] },
    ])
    expect(writes.filter((w) => w === "update circuito_draw_rankings")).toHaveLength(1)
  })
})

describe("mergePlayers: Parque Coin", () => {
  // El libro es solo-agregar: los movimientos siguen en su ficha y cuentan para la vigente por
  // la redirección (lib/data/parque-coin). Las dos pueden tener la racha del mismo mes.
  const streak = (id: number, player_id: string) => ({ id, player_id, amount: 1, reason: "streak", reference: "circuito-mes:2027-03", revision: 1 })

  it("no toca el libro ni lo lee: tampoco falla sin la migración 038", async () => {
    const from = vi.fn(table)
    data.parque_coin_movements = [streak(1, KEEP), streak(2, DROP)]
    const before = structuredClone(data.parque_coin_movements)
    for (let run = 0; run < 2; run++) await mergePlayers({ from } as unknown as SupabaseClient, KEEP, DROP)
    expect(data.parque_coin_movements).toEqual(before)
    expect(from.mock.calls.filter(([name]) => name.startsWith("parque_coin"))).toEqual([])
    expect(data.player_redirects).toContainEqual({ old_player_id: DROP, new_player_id: KEEP, old_slug: "juan-perez" })
  })
})

describe("qué muestra el perfil (migración 040)", () => {
  const row = (player_id: string, show_record: boolean, show_titles: boolean) => ({ player_id, show_record, show_titles })
  const kept = () => data.player_profile_visibility.find((r) => r.player_id === KEEP)

  it("lo que estaba oculto en cualquiera de las dos fichas sigue oculto en la que queda", async () => {
    data.player_profile_visibility = [row(DROP, false, true)]
    await merge()
    expect(kept()).toMatchObject({ show_record: false, show_titles: true })

    data.player_profile_visibility = [row(DROP, false, true), row(KEEP, true, false)]
    await merge()
    expect(kept()).toMatchObject({ show_record: false, show_titles: false })
  })

  it("si la que se va no ocultaba nada, no escribe", async () => {
    data.player_profile_visibility = [row(KEEP, false, true)]
    await merge()
    expect(writes).not.toContain("upsert player_profile_visibility")
  })
})

describe("mergePlayers: nombre de las parejas", () => {
  const participants = (...rows: Row[]) => {
    data.circuito_participants = rows
    return merge()
  }

  it("conserva al compañero que no tiene ficha, esté en el primer lugar o en el segundo", async () => {
    await participants(
      { id: "a", player_id: DROP, player_2_id: null, display_name: "Pérez / Salas" },
      { id: "b", player_id: null, player_2_id: DROP, display_name: "Rivas/Pérez" },
      { id: "c", player_id: DROP, player_2_id: null, display_name: "Juan Pérez" },
    )
    expect(data.circuito_participants.map((p) => p.display_name)).toEqual([
      "Pérez Juan / Salas",
      "Rivas / Pérez Juan",
      "Pérez Juan",
    ])
  })

  it("lo mismo en los Master, también con el compañero a confirmar", async () => {
    data.mid_master_participants = [
      { id: "a", player_id: DROP, player_2_id: null, name: "Pérez / Ibarra" },
      { id: "b", player_id: DROP, player_2_id: null, name: "Juan Pérez / A confirmar" },
    ]
    await merge()
    expect(data.mid_master_participants.map((p) => p.name)).toEqual(["Pérez Juan / Ibarra", "Pérez Juan / A confirmar"])
  })
})
