import { beforeEach, describe, expect, it, vi } from "vitest"
import { createMemoryClient, type FixtureTables } from "@/lib/fixtures/memoryClient"

type DbError = { code: string; message: string }
const db = vi.hoisted(() => ({
  tables: {} as Record<string, Record<string, unknown>[]>,
  calls: [] as { table: string; op: string; payload?: unknown }[],
  errors: {} as Record<string, { code: string; message: string } | undefined>, // por "operación tabla"
  rows: [] as unknown[],
  failRead: "", // tabla que la lectura pública no puede leer
}))

vi.mock("@/lib/supabase/public", () => ({
  createPublicClient: () => {
    const client = createMemoryClient(db.tables as FixtureTables)
    const failed = { data: null, error: { code: "57014", message: "timeout" } }
    const broken: unknown = new Proxy(() => {}, {
      get: (_, key) => (key === "then" ? (resolve: (v: unknown) => unknown) => Promise.resolve(failed).then(resolve) : () => broken),
    })
    return { from: (table: string) => (table === db.failRead ? broken : client.from(table)) }
  },
}))
// Service role falsa: registra cada escritura y contesta el error que se le pida.
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from(table: string) {
      let op = "select"
      const q: Record<string, unknown> = {}
      for (const chained of ["select", "eq", "order", "range", "single"]) q[chained] = () => q
      for (const write of ["insert", "delete"])
        q[write] = (payload?: unknown) => {
          op = write
          db.calls.push({ table, op, payload })
          return q
        }
      q.then = (resolve: (v: unknown) => unknown) => {
        const error = db.errors[`${op} ${table}`] ?? null
        const data = op === "select" ? db.rows : { id: "r1" }
        return Promise.resolve({ data: error ? null : data, error }).then(resolve)
      }
      return q
    },
  }),
}))

import { createCircuitoRegistration, getAmericanoRegistrations, getCircuitoRegistrations } from "../registrations"

const MISSING_TABLE: DbError = { code: "PGRST205", message: "Could not find the table" }
const PHONE = "11 5555 0142"
const valid = {
  playerName: "Salas Martín",
  contactPhone: PHONE,
  entries: [{ categoryId: "single" }, { categoryId: "dobles", partnerName: "Rivas Juan" }],
}

function setEdition(over: Record<string, unknown> = {}) {
  db.tables = {
    circuito_editions: [
      { id: "e2", slug: "argentina-open-2027", name: "Argentina Open", month: 2, year: 2027, status: "upcoming", registration_open: true, ...over },
    ],
    circuito_categories: [
      { id: "single", edition_id: "e2", name: "Caballeros Segunda", slug: "s", type: "single", draw_size: null, sort_order: 0 },
      { id: "dobles", edition_id: "e2", name: "Caballeros Segunda", slug: "d", type: "dobles", draw_size: null, sort_order: 1 },
      { id: "ajena", edition_id: "e3", name: "Caballeros Segunda", slug: "s", type: "single", draw_size: null, sort_order: 0 },
    ],
    circuito_matches: [],
  }
}

let logged: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  setEdition()
  Object.assign(db, { calls: [], errors: {}, rows: [], failRead: "" })
  logged = vi.spyOn(console, "error").mockImplementation(() => {})
  logged.mockClear()
})

const send = (input: unknown = valid) => createCircuitoRegistration({ type: "monthly", slug: "argentina-open-2027" }, input)

describe("createCircuitoRegistration a un americano", () => {
  const SLUG = "doble-24-marzo-2027"
  const toAmericano = (input: unknown, slug = SLUG) => createCircuitoRegistration({ type: "americano", slug }, input)
  const pair = { playerName: "Salas Martín", contactPhone: PHONE, entries: [{ categoryId: "am-segunda", partnerName: "Rivas Juan" }] }
  function setAmericano(over: Record<string, unknown> = {}) {
    db.tables.circuito_americanos = [
      { id: "am1", date: "2027-03-24", kind: "doble", awards_points: true, status: "upcoming", registration_open: true, registration_closes_on: null, ...over },
    ]
    db.tables.circuito_americano_categories = [
      { id: "am-segunda", americano_id: "am1", category_slug: "caballeros-segunda-dobles" },
      { id: "am-tercera-ajena", americano_id: "am2", category_slug: "damas-segunda-dobles" },
    ]
  }
  beforeEach(() => setAmericano())

  it("se guarda con el vínculo al americano y a su categoría, sin los de un torneo mensual", async () => {
    expect(await toAmericano(pair)).toEqual({ ok: true })
    expect(db.calls.map((c) => c.payload)).toEqual([
      { americano_id: "am1", player_name: "Salas Martín", contact_phone: PHONE },
      [{ registration_id: "r1", americano_category_id: "am-segunda", partner_name: "Rivas Juan" }],
    ])
  })

  it("el compañero es obligatorio y las categorías son solo las suyas", async () => {
    const wrong = { ...pair, entries: [{ categoryId: "am-segunda" }, { categoryId: "am-tercera-ajena" }, { categoryId: "dobles" }] }
    expect(await toAmericano(wrong)).toEqual({
      ok: false,
      error: "Revisá los datos marcados en el formulario.",
      fieldErrors: {
        "entries.0.partnerName": "Escribí el nombre de tu pareja en Doble Caballeros Segunda.",
        "entries.1.categoryId": "Elegí una categoría de este torneo.",
        "entries.2.categoryId": "Elegí una categoría de este torneo.",
      },
    })
    expect(db.calls).toEqual([])
  })

  it.each([
    ["cerrada", { registration_open: false }],
    ["de uno ya publicado", { status: "finished" }],
    ["del Aniversario, que no lleva", { kind: "aniversario" }],
    ["de uno que no existe", { date: "2027-03-25" }],
  ])("inscripción %s: no guarda nada", async (_, over) => {
    setAmericano(over)
    expect(await toAmericano(pair)).toEqual({ ok: false, error: "La inscripción está cerrada." })
    expect(await toAmericano(pair, "aniversario-24-marzo-2027")).toMatchObject({ ok: false })
    expect(db.calls).toEqual([])
  })

  it("si no se puede leer dice que no se pudo enviar, y no registra los datos", async () => {
    db.failRead = "circuito_americanos"
    expect(await toAmericano(pair)).toMatchObject({ ok: false, error: expect.stringContaining("No pudimos enviar") })
    expect(JSON.stringify(logged.mock.calls)).not.toMatch(/Salas|5555/)
    expect(db.calls).toEqual([])
  })

  it("un torneo mensual no depende de los americanos", async () => {
    db.failRead = "circuito_americanos"
    expect(await send()).toEqual({ ok: true })
  })
})

describe("createCircuitoRegistration", () => {
  it("guarda el envío y sus categorías; el estado y el pago los pone la base", async () => {
    const forged = { ...valid, status: "confirmed", entries: valid.entries.map((e) => ({ ...e, status: "confirmed", paid: true })) }
    expect(await send(forged)).toEqual({ ok: true })
    expect(db.calls).toEqual([
      {
        table: "circuito_registrations",
        op: "insert",
        payload: { edition_id: "e2", player_name: "Salas Martín", contact_phone: PHONE },
      },
      {
        table: "circuito_registration_categories",
        op: "insert",
        payload: [
          { registration_id: "r1", category_id: "single", partner_name: null },
          { registration_id: "r1", category_id: "dobles", partner_name: "Rivas Juan" },
        ],
      },
    ])
  })

  it.each([
    ["cerrada", { registration_open: false }],
    ["sin la migración 028", { registration_open: undefined }],
    ["de un torneo terminado", { status: "finished" }],
    ["de un torneo que no existe", { slug: "otro" }],
  ])("inscripción %s: no guarda nada", async (_, over) => {
    setEdition(over)
    expect(await send()).toEqual({ ok: false, error: "La inscripción está cerrada." })
    expect(db.calls).toEqual([])
  })

  it.each(["circuito_editions", "circuito_categories"])("si no se puede leer %s dice que no se pudo enviar, no que está cerrada", async (table) => {
    db.failRead = table
    expect(await send()).toEqual({ ok: false, error: "No pudimos enviar la inscripción. Probá de nuevo en unos minutos." })
    expect(db.calls).toEqual([])
  })

  it("datos inválidos o categoría de otro torneo: devuelve el error de cada campo y no guarda", async () => {
    expect(await send({ ...valid, playerName: "", entries: [{ categoryId: "ajena" }, { categoryId: "dobles" }] })).toEqual({
      ok: false,
      error: "Revisá los datos marcados en el formulario.",
      fieldErrors: {
        playerName: "Escribí tu nombre y apellido.",
        "entries.0.categoryId": "Elegí una categoría de este torneo.",
        "entries.1.partnerName": "Escribí el nombre de tu pareja en Doble Caballeros Segunda.",
      },
    })
    expect(db.calls).toEqual([])
  })

  it("si fallan las categorías borra el envío, para no dejar el contacto suelto", async () => {
    db.errors["insert circuito_registration_categories"] = { code: "23503", message: "x" }
    expect(await send()).toMatchObject({ ok: false, error: expect.stringContaining("No pudimos enviar") })
    expect(db.calls.map((c) => `${c.op} ${c.table}`)).toEqual([
      "insert circuito_registrations",
      "insert circuito_registration_categories",
      "delete circuito_registrations",
    ])
    expect(logged).toHaveBeenCalledTimes(1)
  })

  it("si tampoco puede borrar el envío lo registra, solo con el código", async () => {
    db.errors["insert circuito_registration_categories"] = { code: "23503", message: "x" }
    db.errors["delete circuito_registrations"] = { code: "57014", message: `detalle con ${PHONE}` }
    const result = await send()
    expect(result).toMatchObject({ ok: false, error: expect.stringContaining("No pudimos enviar") })
    const log = JSON.stringify(logged.mock.calls)
    expect(log).toContain("57014")
    expect(log).toContain("23503")
    expect(log).not.toContain(PHONE)
    expect(log).not.toContain("Salas")
  })

  it("sin la migración 029 avisa que no se pudo enviar, y no registra datos personales", async () => {
    db.errors["insert circuito_registrations"] = { ...MISSING_TABLE, message: `detalle con ${PHONE}` }
    const result = await send()
    expect(result).toEqual({ ok: false, error: "No pudimos enviar la inscripción. Probá de nuevo en unos minutos." })
    expect(JSON.stringify(logged.mock.calls)).toContain("PGRST205")
    expect(JSON.stringify([result, logged.mock.calls])).not.toContain(PHONE)
  })
})

describe("getCircuitoRegistrations", () => {
  it("arma cada envío con sus categorías", async () => {
    db.rows = [
      {
        id: "r1",
        player_name: "Salas Martín",
        contact_phone: PHONE,
        created_at: "2027-01-20T12:00:00Z",
        circuito_registration_categories: [
          { id: "x", category_id: "dobles", partner_name: "Rivas Juan", status: "confirmed", paid: true },
        ],
      },
    ]
    expect(await getCircuitoRegistrations("e2")).toEqual([
      {
        id: "r1",
        playerName: "Salas Martín",
        contactPhone: PHONE,
        createdAt: "2027-01-20T12:00:00Z",
        entries: [{ id: "x", categoryId: "dobles", partnerName: "Rivas Juan", status: "confirmed", paid: true }],
      },
    ])
  })

  it("sin la migración 029 devuelve vacío; otro error no se hace pasar por vacío", async () => {
    db.errors["select circuito_registrations"] = MISSING_TABLE
    expect(await getCircuitoRegistrations("e2")).toEqual([])
    db.errors["select circuito_registrations"] = { code: "57014", message: "timeout" }
    await expect(getCircuitoRegistrations("e2")).rejects.toThrow("No se pudieron leer las inscripciones.")
  })
})

describe("getAmericanoRegistrations", () => {
  it("da la categoría del americano y las fichas con las que se confirmó", async () => {
    const entry = { category_id: null, americano_category_id: "am-dobles", partner_name: "Rivas Juan", paid: false }
    db.rows = [
      {
        id: "r1", player_name: "Salas Martín", contact_phone: PHONE, created_at: "2027-03-20T12:00:00Z",
        circuito_registration_categories: [
          { ...entry, id: "x", status: "confirmed", player_id: "ana", player_2_id: "bea" },
          { ...entry, id: "y", status: "pending" }, // sin la migración 036
        ],
      },
    ]
    const [registration] = await getAmericanoRegistrations("am")
    expect(registration).toMatchObject({ playerName: "Salas Martín", contactPhone: PHONE })
    expect(registration.entries.map((e) => [e.categoryId, e.status, e.playerIds])).toEqual([
      ["am-dobles", "confirmed", ["ana", "bea"]],
      ["am-dobles", "pending", []],
    ])
  })

  it("sin la tabla (029) o la columna (035) no hay ninguna; otro error se lanza", async () => {
    for (const code of ["PGRST205", "42703"]) {
      db.errors["select circuito_registrations"] = { code, message: "falta" }
      expect(await getAmericanoRegistrations("am")).toEqual([])
    }
    db.errors["select circuito_registrations"] = { code: "57014", message: "timeout" }
    await expect(getAmericanoRegistrations("am")).rejects.toThrow("No se pudieron leer las inscripciones.")
  })
})
