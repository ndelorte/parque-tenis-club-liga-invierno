import { beforeEach, describe, expect, it, vi } from "vitest"
import { LostResultsError } from "@/lib/circuito/zoneTies"

// Empates de zona y resultados que los cambian (S5).

const mocks = vi.hoisted(() => ({ isAdmin: vi.fn(), revalidatePath: vi.fn(), resolve: vi.fn(), submit: vi.fn() }))
vi.mock("@/lib/auth/requireAdmin", () => ({ isRequestFromAdmin: mocks.isAdmin }))
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }))
vi.mock("@/lib/data/circuito/bracket", () => ({}))
vi.mock("@/lib/data/circuito/participants", () => ({}))
vi.mock("@/lib/data/circuito/matches", () => ({ resolveCircuitoZoneTie: mocks.resolve, submitCircuitoMatchResult: mocks.submit }))
vi.mock("@/lib/data/circuito/categories", () => ({}))
vi.mock("@/lib/data/circuito/editions", () => ({}))

import { resolveCircuitoZoneTieAction, submitCircuitoMatchResultAction } from "../circuito"

const id = (n: number) => `${n}`.repeat(8) + "-1111-4111-8111-111111111111"
const CATEGORY = id(9)
const choice = { tiedIds: [id(1), id(2), id(3)], pickedIds: [id(2)] }
const lost = new LostResultsError(["Final: Ana y Bea, 6-4 6-4"])

beforeEach(() => {
  vi.resetAllMocks()
  mocks.isAdmin.mockResolvedValue(true)
})

describe("resolveCircuitoZoneTieAction", () => {
  it("guarda y rearma las páginas de la categoría", async () => {
    expect(await resolveCircuitoZoneTieAction(CATEGORY, choice, "marzo", "segunda")).toEqual({ ok: true })
    expect(mocks.resolve).toHaveBeenCalledWith(CATEGORY, choice, false)
    const paths = mocks.revalidatePath.mock.calls.map(([path]) => path)
    expect(paths).toContain("/circuito-del-parque/torneos/marzo/segunda")
    expect(paths).toContain("/panel-circuito/mensual/marzo/segunda")
  })

  it("si se pierden resultados devuelve cuáles, y al confirmar los pasa", async () => {
    mocks.resolve.mockRejectedValueOnce(lost)
    expect(await resolveCircuitoZoneTieAction(CATEGORY, choice, "marzo", "segunda")).toMatchObject({ ok: false, lostResults: lost.results })
    await resolveCircuitoZoneTieAction(CATEGORY, choice, "marzo", "segunda", true)
    expect(mocks.resolve).toHaveBeenLastCalledWith(CATEGORY, choice, true)
  })

  it("sin ser admin, o con datos mal formados, no escribe", async () => {
    expect(await resolveCircuitoZoneTieAction("x", choice, "e", "c")).toMatchObject({ ok: false })
    expect(await resolveCircuitoZoneTieAction(CATEGORY, { ...choice, tiedIds: [id(1), id(2)] }, "e", "c")).toMatchObject({ ok: false })
    expect(await resolveCircuitoZoneTieAction(CATEGORY, { ...choice, pickedIds: [] }, "e", "c")).toMatchObject({ ok: false })
    expect(await resolveCircuitoZoneTieAction(CATEGORY, null as never, "e", "c")).toMatchObject({ ok: false })
    mocks.isAdmin.mockResolvedValue(false)
    expect(await resolveCircuitoZoneTieAction(CATEGORY, choice, "e", "c")).toEqual({ ok: false, error: "No autorizado." })
    expect(mocks.resolve).not.toHaveBeenCalled()
  })
})

describe("submitCircuitoMatchResultAction", () => {
  it("avisa los resultados que se borrarían y repite con la confirmación", async () => {
    mocks.submit.mockRejectedValueOnce(lost)
    expect(await submitCircuitoMatchResultAction("m", "6-4 6-4", false, "e", "c")).toMatchObject({ ok: false, lostResults: lost.results })
    expect(mocks.submit).toHaveBeenCalledWith("m", "6-4 6-4", false, false)
    expect(await submitCircuitoMatchResultAction("m", "6-4 6-4", false, "e", "c", true)).toEqual({ ok: true })
    expect(mocks.submit).toHaveBeenLastCalledWith("m", "6-4 6-4", false, true)
  })
})
