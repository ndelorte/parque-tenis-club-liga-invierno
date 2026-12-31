import { beforeEach, describe, expect, it, vi } from "vitest"
import { SeedTieError } from "@/lib/circuito/drawSeeding"
import { LostScheduleError } from "@/lib/circuito/matchSchedule"
import { MIGRATION_036_MESSAGE } from "@/lib/circuito/pendingMigrations"

// Confirmar, rechazar y marcar el pago de una inscripción, sobre tablas en memoria.

type Row = Record<string, unknown>
const db = vi.hoisted(() => ({
  tables: {} as Record<string, Record<string, unknown>[]>,
  writes: [] as { table: string; values: Record<string, unknown> }[],
  missing: [] as string[], // columnas o tablas que faltan en la base
  failWrite: "",
}))
const add = vi.hoisted(() => vi.fn())
vi.mock("../participants", () => ({ addCircuitoParticipant: add }))
vi.mock("@/lib/supabase/public", () => ({ createPublicClient: () => ({}) }))
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from(table: string) {
      const filters: ((r: Row) => boolean)[] = []
      let write: ((hit: Row[]) => void) | null = null
      let error: { code: string; message: string } | null = null
      let single = false
      const q: Record<string, unknown> = {
        select: (columns = "") => {
          if (columns.split(/[(),\s]+/).some((c) => db.missing.includes(c))) error = { code: "42703", message: "no column" }
          return q
        },
        maybeSingle: () => ((single = true), q),
        eq: (k: string, v: unknown) => (filters.push((r) => r[k] === v), q),
        in: (k: string, v: unknown[]) => (filters.push((r) => v.includes(r[k])), q),
        match: (m: Row) => (filters.push((r) => Object.entries(m).every(([k, v]) => r[k] === v)), q),
        update: (values: Row) => {
          if (Object.keys(values).some((k) => db.missing.includes(k))) error = { code: "PGRST204", message: "no column" }
          else if (db.failWrite in values) error = { code: "57014", message: `timeout 11 5555 0142` }
          db.writes.push({ table, values })
          write = (hit) => hit.forEach((r) => Object.assign(r, values))
          return q
        },
        upsert: (values: Row) => {
          write = () => {
            const rows = db.tables[table]
            if (!rows.some((r) => Object.entries(values).every(([k, v]) => r[k] === v))) rows.push({ ...values })
          }
          return q
        },
        delete: () => ((write = (hit) => (db.tables[table] = db.tables[table].filter((r) => !hit.includes(r)))), q),
        then: (resolve: (v: unknown) => unknown) => {
          if (db.missing.includes(table)) error = { code: "PGRST205", message: "no table" }
          const hit = (db.tables[table] ?? []).filter((r) => filters.every((f) => f(r)))
          if (!error) write?.(hit)
          const rows = hit.map((r) => ({ ...r }))
          return Promise.resolve({ data: error ? null : single ? (rows[0] ?? null) : rows, error }).then(resolve)
        },
      }
      return q
    },
  }),
}))

import { setRegistrationClosesOn, setRegistrationOpen } from "../editions"
import { setRaceExclusion } from "../raceExclusions"
import {
  confirmAmericanoRegistrationEntry,
  confirmCircuitoRegistrationEntry,
  rejectCircuitoRegistrationEntry,
  reopenAmericanoRegistrationEntry,
  setCircuitoRegistrationPaid,
} from "../registrations"

const entry = (id = "e1") => db.tables.circuito_registration_categories.find((r) => r.id === id)!
const participants = () => db.tables.circuito_participants
const confirm = (over: object = {}) =>
  confirmCircuitoRegistrationEntry({ entryId: "e1", playerId: "ana", player2Id: null, ...over })

let logged: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  const row = (id: string, type: string) => ({
    id, category_id: `cat-${type}`, status: "pending", paid: false, participant_id: null, circuito_categories: { type },
  })
  Object.assign(db, { writes: [], missing: [], failWrite: "-" })
  db.tables = {
    circuito_registration_categories: [row("e1", "single"), row("d1", "dobles")],
    circuito_participants: [],
    circuito_editions: [{ id: "ed", registration_open: false, registration_closes_on: null }],
    circuito_race_exclusions: [],
  }
  add.mockReset()
  add.mockImplementation(async (i: { categoryId: string; playerId: string; player2Id: string | null }) => {
    const participant = { id: `x${participants().length + 1}`, category_id: i.categoryId, player_id: i.playerId, player_2_id: i.player2Id }
    participants().push(participant)
    return participant
  })
  logged = vi.spyOn(console, "error").mockImplementation(() => {})
  logged.mockClear()
})

describe("confirmar", () => {
  it("inscribe por el mismo camino que la carga a mano y guarda qué inscripto quedó", async () => {
    expect(await confirm()).toEqual({ ok: true })
    expect(add).toHaveBeenCalledWith({ categoryId: "cat-single", playerId: "ana", player2Id: null })
    expect(entry()).toMatchObject({ status: "confirmed", participant_id: "x1" })
  })

  it("repetirla, seguida o a la vez, no inscribe dos veces", async () => {
    const both = await Promise.all([confirm(), confirm()])
    expect(both.filter((r) => r.ok)).toHaveLength(1)
    expect(await confirm()).toEqual({ ok: true, notice: "Ya estaba confirmada." })
    expect(participants()).toHaveLength(1)
  })

  it("la de un americano no se confirma por este camino", async () => {
    entry().category_id = null
    entry().circuito_categories = null
    expect(await confirm()).toEqual({ ok: false, error: expect.stringContaining("americano") })
    expect(add).not.toHaveBeenCalled()
    expect(entry().status).toBe("pending")
  })

  it("si ya estaba cargado a mano, no lo agrega otra vez: queda vinculado", async () => {
    participants().push({ id: "mano", category_id: "cat-dobles", player_id: "bea", player_2_id: "ana" })
    const result = await confirm({ entryId: "d1", player2Id: "bea" })
    expect(result).toEqual({ ok: true, notice: expect.stringContaining("Ya estaba entre los inscriptos") })
    expect(add).not.toHaveBeenCalled()
    expect(entry("d1")).toMatchObject({ status: "confirmed", participant_id: "mano" })
  })

  it("si la carga a mano no lo deja (hay resultados, ya está con otra pareja), vuelve a quedar pendiente con el motivo", async () => {
    add.mockRejectedValue(new Error("Ya hay resultados cargados: no se puede modificar."))
    expect(await confirm()).toEqual({ ok: false, error: "Ya hay resultados cargados: no se puede modificar." })
    expect(entry()).toMatchObject({ status: "pending", participant_id: null })
  })

  it("si borraría partidos ya programados sigue pendiente y devuelve cuáles; confirmado, se inscribe", async () => {
    add.mockRejectedValueOnce(new LostScheduleError(["Viernes 5 de febrero, 18:00 h"]))
    expect(await confirm()).toMatchObject({ ok: false, lostSchedule: ["Viernes 5 de febrero, 18:00 h"] })
    expect(entry()).toMatchObject({ status: "pending", participant_id: null })
    expect(await confirm({ confirmedLoss: true })).toEqual({ ok: true })
    expect(add).toHaveBeenLastCalledWith(expect.objectContaining({ confirmedLoss: true }))
  })

  it("con un empate en el Ranking sigue pendiente y devuelve entre quiénes elegir; con la elección se inscribe", async () => {
    const ties = [{ position: 2, firstSeed: 2, slots: 2, entrants: [{ id: "ana", name: "Ana" }, { id: "bea", name: "Bea" }] }]
    add.mockRejectedValueOnce(new SeedTieError(ties))
    expect(await confirm()).toEqual({ ok: false, error: expect.stringContaining("empate"), ties })
    expect(entry()).toMatchObject({ status: "pending", participant_id: null })
    expect(participants()).toEqual([])

    const seedChoices = [{ picked: ["bea", "ana"], among: ["ana", "bea"] }]
    expect(await confirm({ seedChoices })).toEqual({ ok: true })
    expect(add).toHaveBeenLastCalledWith(expect.objectContaining({ playerId: "ana", seedChoices }))
    expect(entry().status).toBe("confirmed")
  })

  it("si se inscribió y falló el sorteo nuevo, queda confirmada y lo avisa", async () => {
    add.mockImplementation(async () => {
      participants().push({ id: "x1", category_id: "cat-single", player_id: "ana", player_2_id: null })
      throw new Error("falló el sorteo")
    })
    expect(await confirm()).toEqual({ ok: true, notice: expect.stringContaining("no se pudo rehacer el cuadro") })
    expect(entry()).toMatchObject({ status: "confirmed", participant_id: "x1" })
  })

  it("en dobles hacen falta las dos fichas, distintas; en single la segunda se ignora", async () => {
    for (const player2Id of [null, "ana"]) {
      expect(await confirm({ entryId: "d1", player2Id })).toMatchObject({ ok: false })
    }
    expect(entry("d1").status).toBe("pending")
    await confirm({ player2Id: "bea" })
    expect(add).toHaveBeenCalledWith({ categoryId: "cat-single", playerId: "ana", player2Id: null })
  })

  it("sin la migración 031 inscribe igual, sin guardar el vínculo", async () => {
    db.missing = ["participant_id"]
    expect(await confirm()).toEqual({ ok: true })
    expect(entry().status).toBe("confirmed")
    expect(logged).not.toHaveBeenCalled()
  })

  it("si falla guardar el vínculo queda confirmada y lo avisa", async () => {
    db.failWrite = "participant_id"
    expect(await confirm()).toEqual({ ok: true, notice: expect.stringContaining("va a figurar sin vínculo") })
    expect(entry().status).toBe("confirmed")
    expect(participants()).toHaveLength(1)
  })

  it("una rechazada o inexistente no se confirma", async () => {
    entry().status = "rejected"
    expect(await confirm()).toMatchObject({ ok: false })
    expect(await confirm({ entryId: "otra" })).toMatchObject({ ok: false })
    expect(add).not.toHaveBeenCalled()
  })
})

describe("rechazar y marcar el pago", () => {
  it("rechaza solo una pendiente, sin borrar nada", async () => {
    expect(await rejectCircuitoRegistrationEntry("e1")).toEqual({ ok: true })
    expect(entry().status).toBe("rejected")
    await confirm({ entryId: "d1", player2Id: "bea" })
    expect(await rejectCircuitoRegistrationEntry("d1")).toMatchObject({ ok: false })
    expect(entry("d1").status).toBe("confirmed")
  })

  it("el pago es de esa categoría y no cambia el estado", async () => {
    expect(await setCircuitoRegistrationPaid("e1", true)).toEqual({ ok: true })
    expect([entry("e1").paid, entry("d1").paid, entry().status]).toEqual([true, false, "pending"])
    await setCircuitoRegistrationPaid("e1", false)
    expect(entry().paid).toBe(false)
    expect(await setCircuitoRegistrationPaid("otra", true)).toMatchObject({ ok: false })
  })

  it("si falla registra el código y nada más", async () => {
    db.failWrite = "paid"
    expect(await setCircuitoRegistrationPaid("e1", true)).toMatchObject({ ok: false })
    expect(logged.mock.calls).toEqual([[expect.any(String), "57014"]])
  })
})

describe("abrir, cerrar y fecha de cierre", () => {
  const edition = () => db.tables.circuito_editions[0]

  it("cada cosa cambia solo lo suyo: la fecha no abre ni cierra", async () => {
    expect(await setRegistrationOpen("ed", true)).toEqual({ ok: true })
    expect(await setRegistrationClosesOn("ed", "2027-01-29")).toEqual({ ok: true })
    expect(edition()).toMatchObject({ registration_open: true, registration_closes_on: "2027-01-29" })
    expect(db.writes.map((w) => Object.keys(w.values))).toEqual([["registration_open"], ["registration_closes_on"]])
    await setRegistrationClosesOn("ed", null)
    expect(edition()).toMatchObject({ registration_open: true, registration_closes_on: null })
  })

  it("sin las migraciones dice cuál falta", async () => {
    db.missing = ["registration_open", "registration_closes_on"]
    expect(await setRegistrationOpen("ed", true)).toMatchObject({ ok: false, error: expect.stringContaining("028") })
    expect(await setRegistrationClosesOn("ed", null)).toMatchObject({ ok: false, error: expect.stringContaining("031") })
  })

  it("una edición que no existe no se da por guardada", async () => {
    expect(await setRegistrationOpen("otra", true)).toMatchObject({ ok: false })
  })
})

describe("fuera de la Carrera", () => {
  const input = { playerId: "ana", categorySlug: "segunda", year: 2027 }

  it("sacar dos veces deja una fila y devolver la borra", async () => {
    await setRaceExclusion({ ...input, excluded: true })
    expect(await setRaceExclusion({ ...input, excluded: true })).toEqual({ ok: true })
    expect(db.tables.circuito_race_exclusions).toEqual([{ player_id: "ana", category_slug: "segunda", year: 2027 }])
    expect(await setRaceExclusion({ ...input, excluded: false })).toEqual({ ok: true })
    expect(db.tables.circuito_race_exclusions).toEqual([])
  })

  it("sin la migración 031 lo dice", async () => {
    db.missing = ["circuito_race_exclusions"]
    expect(await setRaceExclusion({ ...input, excluded: true })).toMatchObject({ ok: false, error: expect.stringContaining("031") })
  })
})

describe("confirmar una inscripción a un americano", () => {
  const americano = (id: string, kind: string, over: object = {}) => ({
    id, status: "pending", paid: false, category_id: null, americano_category_id: `cat-${kind}`, player_id: null, player_2_id: null,
    circuito_registrations: { americano_id: "am" },
    circuito_americano_categories: { americano_id: "am", circuito_americanos: { kind } },
    ...over,
  })
  const confirmAmericano = (over: object = {}) =>
    confirmAmericanoRegistrationEntry({ entryId: "s1", playerId: "ana", player2Id: null, ...over })
  beforeEach(() => {
    db.tables.circuito_registration_categories = [
      americano("s1", "single"), americano("s2", "single"), americano("p1", "doble"), americano("p2", "doble"),
    ]
  })

  it("guarda las fichas en la inscripción y no crea ningún inscripto", async () => {
    expect(await confirmAmericano()).toEqual({ ok: true })
    expect(entry("s1")).toMatchObject({ status: "confirmed", player_id: "ana", player_2_id: null })
    expect(await confirmAmericano({ entryId: "p1", player2Id: "bea" })).toEqual({ ok: true })
    expect(entry("p1")).toMatchObject({ status: "confirmed", player_id: "ana", player_2_id: "bea" })
    expect(add).not.toHaveBeenCalled()
    expect(participants()).toEqual([])
    expect(new Set(db.writes.map((w) => w.table))).toEqual(new Set(["circuito_registration_categories"]))
  })

  it("en doble y mixto hacen falta las dos fichas, distintas; en single no se guarda una segunda", async () => {
    for (const player2Id of [null, "ana"])
      expect(await confirmAmericano({ entryId: "p1", player2Id })).toEqual({ ok: false, error: expect.stringContaining("cada integrante") })
    expect(entry("p1").status).toBe("pending")
    await confirmAmericano({ player2Id: "bea" })
    expect(entry("s1").player_2_id).toBeNull()
  })

  it("la misma pareja anotada dos veces se confirma con aviso; un jugador con otra pareja, no", async () => {
    await confirmAmericano({ entryId: "p1", player2Id: "bea" })
    expect(await confirmAmericano({ entryId: "p2", playerId: "caro", player2Id: "bea" })).toEqual({
      ok: false,
      error: expect.stringContaining("otra pareja"),
    })
    expect(entry("p2").status).toBe("pending")
    expect(await confirmAmericano({ entryId: "p2", playerId: "bea", player2Id: "ana" })).toEqual({
      ok: true,
      notice: expect.stringContaining("una sola vez"),
    })
  })

  it("no se confirma dos veces, ni una rechazada, ni la de un torneo mensual o de otro americano", async () => {
    await confirmAmericano()
    expect(await confirmAmericano({ playerId: "bea" })).toEqual({ ok: true, notice: "Ya estaba confirmada." })
    expect(entry("s1").player_id).toBe("ana")
    Object.assign(entry("s2"), { status: "rejected" })
    expect(await confirmAmericano({ entryId: "s2" })).toMatchObject({ ok: false })
    db.tables.circuito_registration_categories.push(
      americano("mensual", "single", { category_id: "cat", americano_category_id: null, circuito_americano_categories: null }),
      americano("ajena", "single", { circuito_registrations: { americano_id: "otro" } }),
    )
    expect(await confirmAmericano({ entryId: "mensual" })).toEqual({ ok: false, error: expect.stringContaining("no es de un americano") })
    expect(await confirmAmericano({ entryId: "ajena" })).toEqual({ ok: false, error: expect.stringContaining("otro americano") })
    expect(await confirmAmericano({ entryId: "nada" })).toEqual({ ok: false, error: "No se encontró la inscripción." })
  })

  it("sin la migración 036 lo avisa y sigue pendiente; rechazar y «Pagó» andan igual", async () => {
    db.missing = ["player_id"]
    expect(await confirmAmericano()).toEqual({ ok: false, error: MIGRATION_036_MESSAGE })
    expect(entry("s1").status).toBe("pending")
    expect(await setCircuitoRegistrationPaid("s1", true)).toEqual({ ok: true })
    expect(await rejectCircuitoRegistrationEntry("s1")).toEqual({ ok: true })
  })

  it("si falla al guardar no confirma, y el registro no nombra a nadie", async () => {
    db.failWrite = "player_id"
    expect(await confirmAmericano()).toMatchObject({ ok: false })
    expect(entry("s1").status).toBe("pending")
    expect(JSON.stringify(logged.mock.calls)).not.toMatch(/ana|5555/)
  })
})

describe("volver a pendiente una inscripción a un americano", () => {
  const confirmed = (id: string, over: object = {}, americano = "upcoming") => ({
    id, registration_id: "r", status: "confirmed", paid: true, partner_name: "Bea", category_id: null,
    americano_category_id: "cat", player_id: "ana", player_2_id: "bea",
    circuito_americano_categories: { circuito_americanos: { status: americano } },
    ...over,
  })
  const given = (...rows: object[]) => (db.tables.circuito_registration_categories = rows as Row[])
  beforeEach(() => {
    given(confirmed("p1"), confirmed("p2", { player_id: "caro", player_2_id: "dana" }))
    db.tables.circuito_americano_results = []
  })

  it("en una sola escritura cambia el estado y borra las dos fichas; lo demás queda igual", async () => {
    const before = { ...entry("p1") }
    const other = { ...entry("p2") }
    expect(await reopenAmericanoRegistrationEntry("p1")).toEqual({ ok: true })
    expect(entry("p1")).toEqual({ ...before, status: "pending", player_id: null, player_2_id: null, updated_at: expect.any(String) })
    expect(entry("p2")).toEqual(other)
    expect(db.writes).toHaveLength(1)
  })

  it("después se puede confirmar con otra ficha", async () => {
    Object.assign(entry("p1"), {
      circuito_registrations: { americano_id: "am" },
      circuito_americano_categories: { americano_id: "am", circuito_americanos: { kind: "doble", status: "upcoming" } },
    })
    await reopenAmericanoRegistrationEntry("p1")
    expect(await confirmAmericanoRegistrationEntry({ entryId: "p1", playerId: "eva", player2Id: "bea" })).toEqual({ ok: true })
    expect(entry("p1")).toMatchObject({ status: "confirmed", player_id: "eva", player_2_id: "bea" })
  })

  it("con un resultado de cualquiera de los dos en esa categoría lo avisa y no lo borra", async () => {
    const results = [{ id: "x", category_id: "cat", player_id: "bea" }, { id: "y", category_id: "otra", player_id: "caro" }]
    db.tables.circuito_americano_results = results
    expect(await reopenAmericanoRegistrationEntry("p1")).toEqual({ ok: true, notice: expect.stringMatching(/sigue cargado.*Resultados/) })
    expect(entry("p1").status).toBe("pending")
    expect(await reopenAmericanoRegistrationEntry("p2")).toEqual({ ok: true })
    expect(db.tables.circuito_americano_results).toEqual(results)
  })

  it("la de un torneo mensual, la de un americano publicado y las que no están confirmadas no cambian", async () => {
    given(
      confirmed("mensual", { category_id: "c", americano_category_id: null, player_id: null, player_2_id: null, circuito_americano_categories: null }),
      confirmed("publicado", {}, "finished"),
      confirmed("rechazada", { status: "rejected" }),
      confirmed("pendiente", { status: "pending" }),
    )
    const error = async (id: string) => ({ id, ...(await reopenAmericanoRegistrationEntry(id)) })
    expect(await error("mensual")).toMatchObject({ ok: false, error: expect.stringContaining("torneo mensual") })
    expect(await error("publicado")).toMatchObject({ ok: false, error: expect.stringContaining("volvé atrás la publicación") })
    for (const id of ["rechazada", "pendiente"]) expect(await error(id)).toMatchObject({ ok: false, error: expect.stringContaining("ya se había resuelto") })
    expect(await error("nada")).toMatchObject({ ok: false, error: "No se encontró la inscripción." })
    expect(db.writes).toEqual([])
  })

  it("dos veces a la vez: la segunda no la encuentra confirmada", async () => {
    const both = await Promise.all([reopenAmericanoRegistrationEntry("p1"), reopenAmericanoRegistrationEntry("p1")])
    expect(both.filter((r) => r.ok)).toHaveLength(1)
  })

  it("sin la migración 036 lo avisa; si falla no cambia nada y el registro no nombra a nadie", async () => {
    db.missing = ["player_id"]
    expect(await reopenAmericanoRegistrationEntry("p1")).toEqual({ ok: false, error: MIGRATION_036_MESSAGE })
    db.missing = ["circuito_americano_results"]
    expect(await reopenAmericanoRegistrationEntry("p1")).toMatchObject({ ok: false })
    db.missing = []
    db.failWrite = "player_id"
    expect(await reopenAmericanoRegistrationEntry("p1")).toMatchObject({ ok: false })
    expect(entry("p1")).toMatchObject({ status: "confirmed", player_id: "ana" })
    expect(JSON.stringify(logged.mock.calls)).not.toMatch(/ana|bea|5555/i)
  })
})
