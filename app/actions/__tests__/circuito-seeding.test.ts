import { beforeEach, describe, expect, it, vi } from "vitest"
import { SeedTieError } from "@/lib/circuito/drawSeeding"

// Las cuatro acciones que sortean o rehacen el cuadro (S2): devuelven el empate y
// repiten con lo que eligió el organizador.

const mocks = vi.hoisted(() => ({
  isAdmin: vi.fn(),
  revalidatePath: vi.fn(),
  generate: vi.fn(),
  add: vi.fn(),
  addToConfirm: vi.fn(),
  remove: vi.fn(),
}))
vi.mock("@/lib/auth/requireAdmin", () => ({ isRequestFromAdmin: mocks.isAdmin }))
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }))
vi.mock("@/lib/data/circuito/bracket", () => ({ generateAndPersistCircuitoBracket: mocks.generate }))
vi.mock("@/lib/data/circuito/participants", () => ({
  addCircuitoParticipant: mocks.add,
  addCircuitoToConfirmParticipant: mocks.addToConfirm,
  removeCircuitoParticipant: mocks.remove,
}))
vi.mock("@/lib/data/circuito/matches", () => ({}))
vi.mock("@/lib/data/circuito/categories", () => ({}))
vi.mock("@/lib/data/circuito/editions", () => ({}))

import {
  addCircuitoParticipantAction,
  addCircuitoToConfirmAction,
  generateCircuitoBracketAction,
  removeCircuitoParticipantAction,
} from "../circuito"

const ANA = "11111111-1111-4111-8111-111111111111"
const BEA = "22222222-2222-4222-8222-222222222222"
const choices = [{ picked: [BEA, ANA], among: [ANA, BEA] }]
const ties = [{ position: 1, firstSeed: 1, slots: 2, entrants: [{ id: ANA, name: "Ana" }, { id: BEA, name: "Bea" }] }]
type Choices = typeof choices | undefined

beforeEach(() => {
  vi.resetAllMocks()
  mocks.isAdmin.mockResolvedValue(true)
})

describe.each([
  ["generar", mocks.generate, (c?: Choices) => generateCircuitoBracketAction("cat", "ed", "segunda", c)],
  ["agregar", mocks.add, (c?: Choices) => addCircuitoParticipantAction("cat", ANA, null, "ed", "segunda", c)],
  ["agregar «A confirmar»", mocks.addToConfirm, (c?: Choices) => addCircuitoToConfirmAction("cat", "ed", "segunda", c)],
  ["quitar", mocks.remove, (c?: Choices) => removeCircuitoParticipantAction("p1", "ed", "segunda", c)],
])("%s", (_, write, run) => {
  it("con un empate devuelve entre quiénes elegir y no rearma páginas", async () => {
    write.mockRejectedValue(new SeedTieError(ties))
    expect(await run()).toEqual({ ok: false, error: expect.stringContaining("empate"), ties })
    expect(mocks.revalidatePath).not.toHaveBeenCalled()
  })

  it("con otro error, solo el mensaje", async () => {
    write.mockRejectedValue(new Error("Ya hay resultados cargados."))
    expect(await run()).toEqual({ ok: false, error: "Ya hay resultados cargados." })
  })

  it("pasa la elección", async () => {
    expect(await run(choices)).toEqual({ ok: true })
    expect(JSON.stringify(write.mock.calls)).toContain(JSON.stringify(choices))
  })

  it("una elección mal formada, o sin ser admin, no escribe", async () => {
    expect(await run([{ picked: ["x"], among: [] }])).toMatchObject({ ok: false })
    mocks.isAdmin.mockResolvedValue(false)
    expect(await run(choices)).toEqual({ ok: false, error: "No autorizado." })
    expect(write).not.toHaveBeenCalled()
  })
})
