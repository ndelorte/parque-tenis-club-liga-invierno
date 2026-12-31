import { readFileSync } from "node:fs"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  actor: vi.fn(),
  getCoinStart: vi.fn(),
  saveCoinStart: vi.fn(),
  redeemCoins: vi.fn(),
  annulRedemption: vi.fn(),
  adjustCoins: vi.fn(),
  creditCoins: vi.fn(),
  revalidatePath: vi.fn(),
}))
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }))
vi.mock("@/lib/auth/requireAdmin", () => ({ requireAdminActor: mocks.actor }))
vi.mock("@/lib/data/parque-coin", () => mocks)
vi.mock("@/lib/data/parque-coin/credit", () => ({ creditCoins: mocks.creditCoins }))

import { adjustCoinsAction, annulRedemptionAction, creditCoinsAction, redeemCoinsAction, startCoinsAction } from "../parque-coin"

const uuid = "6f1c2f9e-6a53-4e0b-9f0a-0d6f3b8f2a11"
const request = "0b7e9f0c-2d0c-4a51-8a0e-3a8d2d4a7c22"
const redemption = { playerId: uuid, coins: 4, detail: " Una clase ", requestId: request }
const adjustment = { playerId: uuid, coins: -4, detail: "Sobraban", requestId: request }
const annulment = { playerId: uuid, movementId: 3, detail: "Fue un error" }

beforeEach(() => {
  vi.resetAllMocks()
  vi.spyOn(console, "error").mockImplementation(() => {})
  mocks.actor.mockResolvedValue("admin@club")
  mocks.getCoinStart.mockResolvedValue({ migration: null, startedAt: "2027-01-02T12:00:00Z", startedBy: "admin@club" })
  mocks.creditCoins.mockResolvedValue({ ok: true, added: 3, unread: [] })
  for (const write of [mocks.saveCoinStart, mocks.annulRedemption, mocks.adjustCoins]) write.mockResolvedValue({ ok: true })
  mocks.redeemCoins.mockResolvedValue({ ok: true, movementId: 9 })
})

it("sin ser admin no se hace nada", async () => {
  mocks.actor.mockResolvedValue(null)
  const results = await Promise.all([
    startCoinsAction(),
    creditCoinsAction(),
    redeemCoinsAction(redemption),
    adjustCoinsAction(adjustment),
    annulRedemptionAction(annulment),
  ])
  for (const result of results) expect(result).toEqual({ ok: false, error: "No autorizado." })
  for (const write of [mocks.saveCoinStart, mocks.creditCoins, mocks.redeemCoins, mocks.adjustCoins, mocks.annulRedemption])
    expect(write).not.toHaveBeenCalled()
})

describe("empezar", () => {
  it("guarda quién lo decidió y acredita todo", async () => {
    expect(await startCoinsAction()).toMatchObject({ ok: true })
    expect(mocks.saveCoinStart).toHaveBeenCalledExactlyOnceWith("admin@club")
    expect(mocks.creditCoins).toHaveBeenCalledOnce()
  })
  it("si no se pudo guardar no acredita, y si faltó acreditar dice que empezó", async () => {
    mocks.creditCoins.mockRejectedValue(new Error("x"))
    expect(await startCoinsAction()).toMatchObject({ ok: false, error: expect.stringContaining("Parque Coin empezó") })
    mocks.creditCoins.mockClear()
    mocks.saveCoinStart.mockResolvedValue({ ok: false, error: "Falta la migración" })
    expect(await startCoinsAction()).toEqual({ ok: false, error: "Falta la migración" })
    expect(mocks.creditCoins).not.toHaveBeenCalled()
  })
})

it("volver a acreditar dice lo que no se pudo leer", async () => {
  expect(await creditCoinsAction()).toMatchObject({ ok: true })
  mocks.creditCoins.mockResolvedValue({ ok: true, added: 0, unread: ["los americanos", "Interparque"] })
  expect(await creditCoinsAction()).toMatchObject({ ok: false, error: expect.stringContaining("los americanos, Interparque") })
})

describe("a mano", () => {
  it("cada una pasa el pedido y quién lo hizo", async () => {
    expect(await redeemCoinsAction(redemption)).toEqual({ ok: true })
    expect(mocks.redeemCoins).toHaveBeenCalledWith({ playerId: uuid, coins: 4, detail: "Una clase", reference: request, createdBy: "admin@club" })
    expect(await adjustCoinsAction(adjustment)).toEqual({ ok: true })
    expect(mocks.adjustCoins).toHaveBeenCalledWith({ playerId: uuid, coins: -4, detail: "Sobraban", reference: request, createdBy: "admin@club" })
    expect(await annulRedemptionAction(annulment)).toEqual({ ok: true })
    expect(mocks.annulRedemption).toHaveBeenCalledWith({ ...annulment, createdBy: "admin@club" })
    expect(mocks.revalidatePath).toHaveBeenCalledTimes(3)
  })

  it("rechaza datos inválidos sin tocar el libro", async () => {
    for (const coins of [0, -1, 1.5, NaN, 1001, "4"]) expect(await redeemCoinsAction({ ...redemption, coins } as never)).toMatchObject({ ok: false })
    for (const coins of [0, 1.5, -1001]) expect(await adjustCoinsAction({ ...adjustment, coins })).toMatchObject({ ok: false })
    expect(await adjustCoinsAction({ ...adjustment, detail: "  " })).toEqual({ ok: false, error: "Escribí el motivo." })
    expect(await annulRedemptionAction({ ...annulment, detail: "" })).toEqual({ ok: false, error: "Escribí el motivo." })
    expect(await redeemCoinsAction({ ...redemption, playerId: "1,2" })).toMatchObject({ ok: false })
    expect(await redeemCoinsAction({ ...redemption, requestId: "otro" })).toMatchObject({ ok: false })
    for (const write of [mocks.redeemCoins, mocks.adjustCoins, mocks.annulRedemption]) expect(write).not.toHaveBeenCalled()
  })

  it("antes de empezar, o sin la migración, no se puede", async () => {
    mocks.getCoinStart.mockResolvedValue({ migration: null, startedAt: null, startedBy: null })
    expect(await redeemCoinsAction(redemption)).toEqual({ ok: false, error: "Parque Coin todavía no empezó." })
    mocks.getCoinStart.mockResolvedValue({ migration: "Falta la 039" })
    expect(await adjustCoinsAction(adjustment)).toEqual({ ok: false, error: "Falta la 039" })
    expect(mocks.redeemCoins).not.toHaveBeenCalled()
  })

  it("un error inesperado no se muestra con su detalle", async () => {
    mocks.redeemCoins.mockRejectedValue(new Error("fila de Juan Pérez"))
    expect(JSON.stringify(await redeemCoinsAction(redemption))).not.toContain("Juan")
  })
})

// Lo que cambia un resultado, una publicación o de quién es una ficha tiene que acreditar después.
describe("las acciones que cambian lo que da monedas acreditan", () => {
  const source = (file: string) => readFileSync(`app/actions/${file}.ts`, "utf-8")
  const functionBody = (code: string, name: string) => {
    const from = code.search(new RegExp(`function ${name}\\b`))
    expect(from, name).toBeGreaterThan(-1)
    return code.slice(from, code.indexOf("\n}\n", from))
  }
  const credits = (file: string, name: string, through = "creditCoinsLater") =>
    expect(functionBody(source(file), name), name).toContain(`${through}(`)

  it.each([
    "submitCircuitoMatchResultAction",
    "giveWinOverToConfirmAction",
    "resolveCircuitoZoneTieAction",
    "confirmCircuitoParticipantAction",
    "rebuildCircuitoRepechajeAction",
    "refreshCircuitoRepechajeAction",
    "mergeParticipantPlayerAction",
  ])("circuito.ts: %s", (name) => credits("circuito", name))

  it.each(["updateInterparqueMatchResult", "deleteInterparqueMatch", "setInterparqueChampion", "updateInterparqueEdition", "setInterparqueProfile"])(
    "interparque.ts: %s",
    (name) => credits("interparque", name),
  )

  it("americanos: todo lo que se guarda", () => {
    credits("circuito-americanos", "save")
    for (const name of ["setAmericanoPublishedAction", "saveAmericanoResultsAction", "setAmericanoDateAction", "setAmericanoCategoriesAction"])
      credits("circuito-americanos", name, "save")
  })

  it("Mid Master y Final Master: todo lo que se guarda", () => {
    credits("mid-master", "revalidateMm")
    for (const name of ["updateMmMatchResult", "clearMmMatchResult", "resolveMasterZoneTieAction", "resolveKnockoutParticipants", "updateMmParticipant"])
      credits("mid-master", name, "revalidateMm")
    credits("final-master", "revalidateAll")
    for (const name of ["publishFinalMasterAction", "unpublishFinalMasterAction", "setFinalMasterPartnerAction", "drawFinalMasterCategoryAction", "undoFinalMasterDrawAction"])
      credits("final-master", name, "revalidateAll")
  })
})
