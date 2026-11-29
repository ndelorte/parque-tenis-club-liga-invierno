/* eslint-disable @typescript-eslint/no-explicit-any -- base de datos simulada mínima, solo para este test */
import { describe, it, expect, vi, beforeEach } from "vitest"

type Row = Record<string, any>
const state = vi.hoisted(() => ({ tables: {} as Record<string, Row[]>, admin: true, revalidated: [] as string[] }))

vi.mock("next/cache", () => ({ revalidatePath: (p: string) => state.revalidated.push(p) }))
vi.mock("@/lib/auth/requireAdmin", () => ({ isRequestFromAdmin: async () => state.admin }))
vi.mock("@/lib/data/final-master", () => ({
  rankFinalMasterEntries: async () => [],
  getFinalMasterCategorySummaries: async () => [],
}))
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => {
    const builder = (table: string) => {
      let op: "select" | "update" | "delete" | "insert" = "select"
      let payload: any
      let single = false
      const filters: Array<(r: Row) => boolean> = []
      const run = () => {
        const rows = state.tables[table] ?? []
        const matched = rows.filter((r) => filters.every((f) => f(r)))
        if (op === "update") matched.forEach((r) => Object.assign(r, payload))
        return { data: single ? (matched[0] ?? null) : matched, error: null }
      }
      const api: any = {
        select: () => api,
        insert: (p: Row) => ((op = "insert"), (payload = p), api),
        update: (p: Row) => ((op = "update"), (payload = p), api),
        delete: () => ((op = "delete"), api),
        eq: (c: string, v: any) => (filters.push((r) => r[c] === v), api),
        maybeSingle: () => ((single = true), api),
        then: (res: any, rej: any) => Promise.resolve(run()).then(res, rej),
      }
      return api
    }
    return { from: builder }
  },
}))

import {
  addFinalMasterEntryAction,
  drawFinalMasterCategoryAction,
  finishFinalMasterAction,
  publishFinalMasterAction,
  reopenFinalMasterAction,
  undoFinalMasterDrawAction,
  unpublishFinalMasterAction,
} from "../final-master"

const EDITION_ID = "11111111-1111-4111-8111-111111111111"
const CATEGORY_ID = "22222222-2222-4222-8222-222222222222"

function setEdition(status: string, slug = "final-master-2026") {
  state.tables = {
    mid_master_editions: [{ id: EDITION_ID, slug, year: 2026, status }],
    mid_master_categories: [{ id: CATEGORY_ID, edition_id: EDITION_ID, slug: "libre", type: "singles" }],
  }
}
const statusNow = () => state.tables.mid_master_editions[0].status

beforeEach(() => {
  state.admin = true
  state.revalidated = []
})

describe("finishFinalMasterAction", () => {
  it("pasa de publicado a finalizado y revalida el sitio", async () => {
    setEdition("active")
    expect(await finishFinalMasterAction(EDITION_ID)).toEqual({ ok: true })
    expect(statusNow()).toBe("finished")
    expect(state.revalidated).toEqual(expect.arrayContaining(["/panel-circuito", "/circuito-del-parque", "/"]))
  })

  it("rechaza si no es admin, si el id no es válido y si no es un Final Master", async () => {
    setEdition("active")
    state.admin = false
    expect(await finishFinalMasterAction(EDITION_ID)).toEqual({ ok: false, error: "No autorizado." })
    state.admin = true
    expect(await finishFinalMasterAction("abc")).toMatchObject({ ok: false })
    setEdition("active", "mid-master-2026")
    expect(await finishFinalMasterAction(EDITION_ID)).toMatchObject({ ok: false, error: "No se encontró el Final Master." })
    expect(statusNow()).toBe("active")
  })

  it("no finaliza un borrador ni uno ya finalizado", async () => {
    setEdition("upcoming")
    expect(await finishFinalMasterAction(EDITION_ID)).toMatchObject({ ok: false, error: expect.stringContaining("publicado") })
    expect(statusNow()).toBe("upcoming")
    setEdition("finished")
    expect(await finishFinalMasterAction(EDITION_ID)).toMatchObject({ ok: false, error: expect.stringContaining("ya está finalizado") })
  })
})

describe("reopenFinalMasterAction", () => {
  it("pasa de finalizado a publicado", async () => {
    setEdition("finished")
    expect(await reopenFinalMasterAction(EDITION_ID)).toEqual({ ok: true })
    expect(statusNow()).toBe("active")
  })

  it("rechaza si el torneo no está finalizado", async () => {
    setEdition("active")
    expect(await reopenFinalMasterAction(EDITION_ID)).toMatchObject({ ok: false })
    setEdition("upcoming")
    expect(await reopenFinalMasterAction(EDITION_ID)).toMatchObject({ ok: false })
    expect(statusNow()).toBe("upcoming")
  })
})

describe("despublicar / publicar con el torneo finalizado", () => {
  it("no se puede despublicar un torneo finalizado", async () => {
    setEdition("finished")
    expect(await unpublishFinalMasterAction(EDITION_ID)).toMatchObject({ ok: false, error: expect.stringContaining("finalizado") })
    expect(statusNow()).toBe("finished")
  })

  it("no se puede publicar un torneo finalizado", async () => {
    setEdition("finished")
    expect(await publishFinalMasterAction(EDITION_ID)).toMatchObject({ ok: false })
    expect(statusNow()).toBe("finished")
  })

  it("despublicar un publicado lo deja en borrador", async () => {
    setEdition("active")
    expect(await unpublishFinalMasterAction(EDITION_ID)).toEqual({ ok: true })
    expect(statusNow()).toBe("upcoming")
  })
})

describe("con el torneo finalizado se rechazan inscriptos y cuadros", () => {
  it("agregar inscripto, sortear y deshacer cuadros devuelven el aviso", async () => {
    setEdition("finished")
    const lock = expect.stringContaining("finalizado")
    expect(await addFinalMasterEntryAction(CATEGORY_ID, "p1")).toMatchObject({ ok: false, error: lock })
    expect(await drawFinalMasterCategoryAction(CATEGORY_ID)).toMatchObject({ ok: false, error: lock })
    expect(await undoFinalMasterDrawAction(CATEGORY_ID)).toMatchObject({ ok: false, error: lock })
  })
})
