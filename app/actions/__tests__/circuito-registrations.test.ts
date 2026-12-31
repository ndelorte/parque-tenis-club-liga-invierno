import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  isAdmin: vi.fn(),
  revalidatePath: vi.fn(),
  open: vi.fn(),
  closesOn: vi.fn(),
  confirm: vi.fn(),
  reject: vi.fn(),
  paid: vi.fn(),
  race: vi.fn(),
  confirmAmericano: vi.fn(),
  reopenAmericano: vi.fn(),
}))
vi.mock("@/lib/auth/requireAdmin", () => ({ isRequestFromAdmin: mocks.isAdmin }))
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }))
vi.mock("@/lib/data/circuito/editions", () => ({ setRegistrationOpen: mocks.open, setRegistrationClosesOn: mocks.closesOn }))
vi.mock("@/lib/data/circuito/registrations", () => ({
  confirmAmericanoRegistrationEntry: mocks.confirmAmericano,
  confirmCircuitoRegistrationEntry: mocks.confirm,
  rejectCircuitoRegistrationEntry: mocks.reject,
  reopenAmericanoRegistrationEntry: mocks.reopenAmericano,
  setCircuitoRegistrationPaid: mocks.paid,
}))
vi.mock("@/lib/data/circuito/raceExclusions", () => ({ setRaceExclusion: mocks.race }))

import {
  confirmAmericanoEntriesAction,
  confirmRegistrationEntriesAction,
  rejectAmericanoEntryAction,
  rejectRegistrationEntryAction,
  reopenAmericanoEntryAction,
  setAmericanoEntryPaidAction,
  setRaceExclusionAction,
  setRegistrationClosesOnAction,
  setRegistrationOpenAction,
  setRegistrationPaidAction,
} from "../circuito-registrations"

const id = (n: number) => `${n}1111111-1111-4111-8111-111111111111`
const EDITION = "argentina-open-2027"
const entry = (n: number) => ({ entryId: id(n), categorySlug: `cat-${n}`, playerId: id(8), player2Id: null })
const americanoEntry = (n: number) => ({ entryId: id(n), playerId: id(8), player2Id: id(9) })
const race = { playerId: id(8), raceSlug: "segunda", year: 2027, excluded: true, editionSlug: EDITION, categorySlug: "segunda" }
const revalidated = () => mocks.revalidatePath.mock.calls.map(([path]) => path)
const writers = [mocks.open, mocks.closesOn, mocks.confirm, mocks.reject, mocks.paid, mocks.race, mocks.confirmAmericano, mocks.reopenAmericano]

let logged: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  vi.resetAllMocks()
  mocks.isAdmin.mockResolvedValue(true)
  for (const write of writers) write.mockResolvedValue({ ok: true })
  logged = vi.spyOn(console, "error").mockImplementation(() => {})
})

const all = {
  abrir: () => setRegistrationOpenAction(id(1), EDITION, true),
  fecha: () => setRegistrationClosesOnAction(id(1), EDITION, "2027-01-29"),
  confirmar: () => confirmRegistrationEntriesAction({ editionSlug: EDITION, entries: [entry(1)] }),
  rechazar: () => rejectRegistrationEntryAction(id(1), EDITION),
  pago: () => setRegistrationPaidAction(id(1), EDITION, true),
  carrera: () => setRaceExclusionAction(race),
  "confirmar en un americano": () => confirmAmericanoEntriesAction({ americanoId: id(7), entries: [americanoEntry(1)] }),
  "rechazar en un americano": () => rejectAmericanoEntryAction(id(1), id(7)),
  "volver a pendiente en un americano": () => reopenAmericanoEntryAction(id(1)),
  "pago en un americano": () => setAmericanoEntryPaidAction(id(1), id(7), true),
}

describe.each(Object.entries(all))("%s", (_, run) => {
  it("sin ser admin no escribe ni rearma páginas", async () => {
    mocks.isAdmin.mockResolvedValue(false)
    expect(await run()).toEqual({ ok: false, error: "No autorizado." })
    for (const write of writers) expect(write).not.toHaveBeenCalled()
    expect(mocks.revalidatePath).not.toHaveBeenCalled()
  })

  it("una falla inesperada no muestra ni registra el detalle", async () => {
    for (const write of writers) write.mockRejectedValue(new Error("Salas Martín 11 5555 0142"))
    expect(JSON.stringify(await run())).toContain("No se pudo guardar el cambio")
    expect(JSON.stringify(logged.mock.calls)).not.toMatch(/Salas|5555/)
  })
})

describe("abrir, cerrar y fecha", () => {
  it.each([all.abrir, all.fecha])("rearma los torneos, las páginas de inscripción y la landing de cualquier torneo", async (run) => {
    expect(await run()).toEqual({ ok: true })
    expect(revalidated()).toEqual(
      expect.arrayContaining([
        "/circuito-del-parque",
        "/circuito-del-parque/torneos",
        "/circuito-del-parque/torneos/[edition]",
        "/circuito-del-parque/inscripcion",
        "/circuito-del-parque/inscripcion/[edition]",
        `/panel-circuito/mensual/${EDITION}`,
      ]),
    )
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/circuito-del-parque/torneos/[edition]", "page")
  })

  it("una fecha inválida no se guarda; sin fecha, se borra", async () => {
    for (const date of ["2027-02-30", "29/01/2027", ""]) {
      expect(await setRegistrationClosesOnAction(id(1), EDITION, date)).toMatchObject({ ok: false })
    }
    expect(mocks.closesOn).not.toHaveBeenCalled()
    await setRegistrationClosesOnAction(id(1), EDITION, null)
    expect(mocks.closesOn).toHaveBeenCalledWith(id(1), null)
  })
})

describe("confirmar todo el envío", () => {
  it("resuelve cada categoría por separado: si una falla, las demás se confirman igual", async () => {
    mocks.confirm.mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({ ok: false, error: "Ya hay resultados." })
    const response = await confirmRegistrationEntriesAction({ editionSlug: EDITION, entries: [entry(1), entry(2), entry(3)] })
    expect(response).toEqual({
      ok: true,
      results: [
        { ok: true, entryId: id(1) },
        { ok: false, error: "Ya hay resultados.", entryId: id(2) },
        { ok: true, entryId: id(3) },
      ],
    })
    expect(revalidated()).toEqual(
      expect.arrayContaining([
        `/circuito-del-parque/torneos/${EDITION}/cat-1`,
        `/circuito-del-parque/torneos/${EDITION}/cat-3`,
        `/panel-circuito/mensual/${EDITION}`,
      ]),
    )
  })

  it("devuelve el empate de una categoría y, al reintentar, manda lo elegido", async () => {
    const ties = [{ position: 1, firstSeed: 1, slots: 2, entrants: [] }]
    mocks.confirm.mockResolvedValueOnce({ ok: false, error: "Hay un empate", ties })
    expect(await confirmRegistrationEntriesAction({ editionSlug: EDITION, entries: [entry(1)] })).toEqual({
      ok: true,
      results: [{ entryId: id(1), ok: false, error: "Hay un empate", ties }],
    })
    const seedChoices = [{ picked: [id(8)], among: [id(8), id(9)] }]
    await confirmRegistrationEntriesAction({ editionSlug: EDITION, entries: [{ ...entry(1), seedChoices }] })
    expect(mocks.confirm).toHaveBeenLastCalledWith(expect.objectContaining({ entryId: id(1), seedChoices }))
  })

  it("sin la ficha elegida no se confirma nada", async () => {
    const entries = [{ ...entry(1), playerId: "" }]
    expect(await confirmRegistrationEntriesAction({ editionSlug: EDITION, entries })).toMatchObject({ ok: false })
    expect(mocks.confirm).not.toHaveBeenCalled()
  })
})

describe("americanos", () => {
  it("confirma cada categoría por separado y rearma solo la página del panel", async () => {
    mocks.confirmAmericano.mockResolvedValueOnce({ ok: false, error: "x" }).mockResolvedValueOnce({ ok: true })
    const response = await confirmAmericanoEntriesAction({ americanoId: id(7), entries: [americanoEntry(1), americanoEntry(2)] })
    expect(response).toEqual({ ok: true, results: [{ ok: false, error: "x", entryId: id(1) }, { ok: true, entryId: id(2) }] })
    expect(mocks.confirmAmericano).toHaveBeenCalledWith(americanoEntry(1))
    await rejectAmericanoEntryAction(id(1), id(7))
    await setAmericanoEntryPaidAction(id(1), id(7), false)
    expect(mocks.paid).toHaveBeenCalledWith(id(1), false)
    expect(new Set(revalidated())).toEqual(new Set([`/panel-circuito/americanos/${id(7)}`]))
    expect(mocks.confirm).not.toHaveBeenCalled()
  })

  it("volver a pendiente devuelve el aviso y rearma las páginas de los americanos, no las de un torneo", async () => {
    mocks.reopenAmericano.mockResolvedValue({ ok: true, notice: "sigue cargado" })
    expect(await reopenAmericanoEntryAction(id(1))).toEqual({ ok: true, notice: "sigue cargado" })
    expect(mocks.reopenAmericano).toHaveBeenCalledWith(id(1))
    expect(revalidated()).toContain("/panel-circuito/americanos/[id]")
    expect(revalidated().some((path) => path.startsWith("/panel-circuito/mensual"))).toBe(false)
  })

  it("con datos inválidos no escribe nada", async () => {
    const invalid = [
      confirmAmericanoEntriesAction({ americanoId: "x", entries: [americanoEntry(1)] }),
      confirmAmericanoEntriesAction({ americanoId: id(7), entries: [{ ...americanoEntry(1), playerId: "" }] }),
      rejectAmericanoEntryAction(id(1), "x"),
      setAmericanoEntryPaidAction("x", id(7), true),
      reopenAmericanoEntryAction("x"),
    ]
    for (const result of await Promise.all(invalid)) expect(result).toMatchObject({ ok: false })
    for (const write of writers) expect(write).not.toHaveBeenCalled()
  })
})

describe("Carrera", () => {
  it("rearma el Ranking y el Final Master; antes de 2027 no existe", async () => {
    expect(await setRaceExclusionAction(race)).toEqual({ ok: true })
    expect(mocks.race).toHaveBeenCalledWith({ playerId: id(8), categorySlug: "segunda", year: 2027, excluded: true })
    expect(revalidated()).toEqual(expect.arrayContaining(["/circuito-del-parque/ranking", "/circuito-del-parque/final-master"]))
    expect(await setRaceExclusionAction({ ...race, year: 2026 })).toMatchObject({ ok: false })
  })
})
