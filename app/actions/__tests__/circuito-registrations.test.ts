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
}))
vi.mock("@/lib/auth/requireAdmin", () => ({ isRequestFromAdmin: mocks.isAdmin }))
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }))
vi.mock("@/lib/data/circuito/editions", () => ({ setRegistrationOpen: mocks.open, setRegistrationClosesOn: mocks.closesOn }))
vi.mock("@/lib/data/circuito/registrations", () => ({
  confirmCircuitoRegistrationEntry: mocks.confirm,
  rejectCircuitoRegistrationEntry: mocks.reject,
  setCircuitoRegistrationPaid: mocks.paid,
}))
vi.mock("@/lib/data/circuito/raceExclusions", () => ({ setRaceExclusion: mocks.race }))

import {
  confirmRegistrationEntriesAction,
  rejectRegistrationEntryAction,
  setRaceExclusionAction,
  setRegistrationClosesOnAction,
  setRegistrationOpenAction,
  setRegistrationPaidAction,
} from "../circuito-registrations"

const id = (n: number) => `${n}1111111-1111-4111-8111-111111111111`
const EDITION = "argentina-open-2027"
const entry = (n: number) => ({ entryId: id(n), categorySlug: `cat-${n}`, playerId: id(8), player2Id: null })
const race = { playerId: id(8), raceSlug: "segunda", year: 2027, excluded: true, editionSlug: EDITION, categorySlug: "segunda" }
const revalidated = () => mocks.revalidatePath.mock.calls.map(([path]) => path)
const writers = [mocks.open, mocks.closesOn, mocks.confirm, mocks.reject, mocks.paid, mocks.race]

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

describe("Carrera", () => {
  it("rearma el Ranking y el Final Master; antes de 2027 no existe", async () => {
    expect(await setRaceExclusionAction(race)).toEqual({ ok: true })
    expect(mocks.race).toHaveBeenCalledWith({ playerId: id(8), categorySlug: "segunda", year: 2027, excluded: true })
    expect(revalidated()).toEqual(expect.arrayContaining(["/circuito-del-parque/ranking", "/circuito-del-parque/final-master"]))
    expect(await setRaceExclusionAction({ ...race, year: 2026 })).toMatchObject({ ok: false })
  })
})
