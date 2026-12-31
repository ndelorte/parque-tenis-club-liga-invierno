import { beforeEach, describe, expect, it, vi } from "vitest"

const { isAdmin, revalidatePath } = vi.hoisted(() => ({ isAdmin: vi.fn(), revalidatePath: vi.fn() }))
const writers = vi.hoisted(() => ({
  createAmericano: vi.fn(),
  setAmericanoCategories: vi.fn(),
  setAmericanoDate: vi.fn(),
  setAmericanoWinner: vi.fn(),
  saveAmericanoResults: vi.fn(),
  setAmericanoPublished: vi.fn(),
  setAmericanoRegistrationOpen: vi.fn(),
  setAmericanoRegistrationClosesOn: vi.fn(),
}))
vi.mock("@/lib/auth/requireAdmin", () => ({ isRequestFromAdmin: isAdmin }))
vi.mock("next/cache", () => ({ revalidatePath: revalidatePath }))
vi.mock("@/lib/data/circuito/americanos", () => writers)

import {
  createAmericanoAction,
  saveAmericanoResultsAction,
  setAmericanoCategoriesAction,
  setAmericanoDateAction,
  setAmericanoPublishedAction,
  setAmericanoRegistrationClosesOnAction,
  setAmericanoRegistrationOpenAction,
  setAmericanoWinnerAction,
} from "../circuito-americanos"

const id = (n: number) => `${n}1111111-1111-4111-8111-111111111111`
const results = [{ step: "champion" as const, playerIds: [id(2), id(3)] }]

let logged: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  vi.resetAllMocks()
  isAdmin.mockResolvedValue(true)
  for (const write of Object.values(writers)) write.mockResolvedValue({ ok: true })
  logged = vi.spyOn(console, "error").mockImplementation(() => {})
})

const all = {
  crear: () => createAmericanoAction({ date: "2027-03-24", kind: "doble" }),
  fecha: () => setAmericanoDateAction(id(1), "2027-03-25"),
  ganador: () => setAmericanoWinnerAction(id(1), " Los Lapachos "),
  categorías: () => setAmericanoCategoriesAction(id(1), ["caballeros-segunda-dobles"]),
  resultados: () => saveAmericanoResultsAction(id(1), results),
  publicar: () => setAmericanoPublishedAction(id(1), true),
  inscripción: () => setAmericanoRegistrationOpenAction(id(1), true),
  cierre: () => setAmericanoRegistrationClosesOnAction(id(1), "2027-03-21"),
}

describe.each(Object.entries(all))("%s", (_, run) => {
  it("sin ser admin no escribe ni rearma páginas", async () => {
    isAdmin.mockResolvedValue(false)
    expect(await run()).toEqual({ ok: false, error: "No autorizado." })
    for (const write of Object.values(writers)) expect(write).not.toHaveBeenCalled()
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it("guarda y rearma las páginas de los americanos, las inscripciones y los rankings", async () => {
    expect(await run()).toEqual({ ok: true })
    const paths = revalidatePath.mock.calls.map(([path]) => path)
    expect(paths).toEqual(
      expect.arrayContaining([
        "/panel-circuito/americanos",
        "/panel-circuito/americanos/[id]",
        "/circuito-del-parque/americanos",
        "/circuito-del-parque/americanos/[slug]",
        "/circuito-del-parque/inscripcion",
        "/circuito-del-parque/inscripcion/americano/[slug]",
        "/circuito-del-parque/ranking",
        "/circuito-del-parque/final-master",
        "/circuito-del-parque",
        "/circuito-del-parque/torneos",
        "/circuito-del-parque/torneos/[edition]",
      ]),
    )
  })

  it("una falla inesperada no muestra ni registra el detalle", async () => {
    for (const write of Object.values(writers)) write.mockRejectedValue(new Error("Lapacho Ciro"))
    expect(await run()).toEqual({ ok: false, error: expect.stringContaining("No se pudo guardar el cambio") })
    expect(JSON.stringify(logged.mock.calls)).not.toContain("Lapacho")
  })
})

it("manda lo validado a cada función", async () => {
  for (const run of Object.values(all)) await run()
  expect(writers.createAmericano).toHaveBeenCalledWith({ date: "2027-03-24", kind: "doble" })
  expect(writers.setAmericanoDate).toHaveBeenCalledWith(id(1), "2027-03-25")
  expect(writers.setAmericanoWinner).toHaveBeenCalledWith(id(1), "Los Lapachos")
  expect(writers.setAmericanoCategories).toHaveBeenCalledWith(id(1), ["caballeros-segunda-dobles"])
  expect(writers.saveAmericanoResults).toHaveBeenCalledWith(id(1), results)
  expect(writers.setAmericanoPublished).toHaveBeenCalledWith(id(1), true)
  expect(writers.setAmericanoRegistrationOpen).toHaveBeenCalledWith(id(1), true)
  expect(writers.setAmericanoRegistrationClosesOn).toHaveBeenCalledWith(id(1), "2027-03-21")
  await setAmericanoRegistrationClosesOnAction(id(1), null)
  expect(writers.setAmericanoRegistrationClosesOn).toHaveBeenLastCalledWith(id(1), null)
})

it("con datos inválidos no escribe nada", async () => {
  const invalid = [
    createAmericanoAction({ date: "2027-02-30", kind: "doble" }),
    createAmericanoAction({ date: "2027-03-24", kind: "triple" as never }),
    setAmericanoDateAction(id(1), "2027-02-30"),
    setAmericanoWinnerAction(id(1), "x".repeat(81)),
    setAmericanoCategoriesAction("x", []),
    saveAmericanoResultsAction(id(1), [{ step: "winner" as never, playerIds: [id(2)] }]),
    saveAmericanoResultsAction(id(1), [{ step: "champion", playerIds: ["ana"] }]),
    saveAmericanoResultsAction(id(1), [{ step: "champion", playerIds: [] }]),
    setAmericanoPublishedAction(id(1), "si" as never),
    setAmericanoRegistrationOpenAction("x", true),
    setAmericanoRegistrationClosesOnAction(id(1), "21/3/2027"),
  ]
  for (const result of await Promise.all(invalid)) expect(result).toMatchObject({ ok: false })
  for (const write of Object.values(writers)) expect(write).not.toHaveBeenCalled()
})
