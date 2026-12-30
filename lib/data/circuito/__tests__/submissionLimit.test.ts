import { beforeEach, expect, it, vi } from "vitest"

type Row = { id: number; form: string; origin_hash: string; created_at: string }
const db = vi.hoisted(() => ({
  rows: [] as { id: number; form: string; origin_hash: string; created_at: string }[],
  errors: {} as Record<string, { code: string; message: string } | undefined>, // por operación
  nextId: 1,
}))

// Tabla en memoria con lo justo que usa el límite.
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from() {
      let op = "count"
      const filters: ((r: Row) => boolean)[] = []
      const run = () => {
        const error = db.errors[op]
        if (error) return { data: null, count: null, error }
        const found = db.rows.filter((r) => filters.every((f) => f(r)))
        if (op === "delete") db.rows = db.rows.filter((r) => !found.includes(r))
        return { data: op === "insert" ? db.rows.at(-1) : null, count: found.length, error: null }
      }
      const q: Record<string, unknown> = {
        insert(row: Omit<Row, "id">) {
          op = "insert"
          if (!db.errors.insert) db.rows.push({ ...row, id: db.nextId++ })
          return q
        },
        delete: () => ((op = "delete"), q),
        select: () => q,
        single: () => q,
        eq: (k: keyof Row, v: unknown) => (filters.push((r) => r[k] === v), q),
        gte: (k: keyof Row, v: string) => (filters.push((r) => r[k] >= v), q),
        lt: (k: keyof Row, v: string) => (filters.push((r) => r[k] < v), q),
        then: (resolve: (v: unknown) => unknown) => Promise.resolve(run()).then(resolve),
      }
      return q
    },
  }),
}))

import { allowSubmission, SUBMISSION_LIMIT } from "../submissionLimit"

const START = Date.parse("2027-01-15T15:00:00Z")
const at = (minutes: number) => new Date(START + minutes * 60_000)
const send = (minutes: number, origin = "a", form = "circuito-inscripcion") => allowSubmission(form, origin, at(minutes))

let logged: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  Object.assign(db, { rows: [], errors: {} })
  logged = vi.spyOn(console, "error").mockImplementation(() => {})
  logged.mockClear()
})

it("deja pasar hasta el tope, frena al que sigue y no frena a otro origen", async () => {
  for (let i = 0; i < SUBMISSION_LIMIT.max; i++) expect(await send(0)).toBe(true)
  expect(await send(1)).toBe(false)
  expect(await send(1, "b")).toBe(true)
  expect(await send(1, "a", "otro-formulario")).toBe(true)
})

it("se recupera al pasar la ventana, aunque se haya seguido insistiendo", async () => {
  for (let i = 0; i < SUBMISSION_LIMIT.max; i++) await send(0)
  for (let minute = 1; minute < SUBMISSION_LIMIT.windowMinutes; minute++) expect(await send(minute)).toBe(false)
  expect(await send(SUBMISSION_LIMIT.windowMinutes + 1)).toBe(true)
  // Lo vencido se borra: no quedan huellas viejas.
  expect(db.rows).toHaveLength(1)
})

it("sin la migración 030 deja pasar sin avisos", async () => {
  db.errors.insert = { code: "PGRST205", message: "Could not find the table" }
  for (let i = 0; i <= SUBMISSION_LIMIT.max; i++) expect(await send(0)).toBe(true)
  expect(logged).not.toHaveBeenCalled()
})

it("si falla la base deja pasar y registra solo el código", async () => {
  db.errors.count = { code: "57014", message: "detalle" }
  expect(await send(0)).toBe(true)
  expect(JSON.stringify(logged.mock.calls)).toContain("57014")
  expect(JSON.stringify(logged.mock.calls)).not.toContain("detalle")
})
