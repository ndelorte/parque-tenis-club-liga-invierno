import { beforeEach, describe, expect, it, vi } from "vitest"

const create = vi.hoisted(() => vi.fn())
const allow = vi.hoisted(() => vi.fn())
vi.mock("@/lib/data/circuito/registrations", () => ({ createCircuitoRegistration: create }))
vi.mock("@/lib/data/circuito/submissionLimit", () => ({ allowSubmission: allow }))
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": "203.0.113.7" }) }))

import { submitCircuitoRegistration } from "../circuito-registration-public"

const PHONE = "11 5555 0142"
const input = { playerName: "Salas Martín", contactPhone: PHONE, entries: [{ categoryId: "c" }], website: "" }
const NOT_SENT = { ok: false, error: "No pudimos enviar la inscripción. Probá de nuevo en unos minutos." }

let logged: ReturnType<typeof vi.spyOn>
beforeEach(() => {
  vi.resetAllMocks()
  create.mockResolvedValue({ ok: true })
  allow.mockResolvedValue(true)
  logged = vi.spyOn(console, "error").mockImplementation(() => {})
})

describe("submitCircuitoRegistration", () => {
  it("dentro del límite, da de alta y devuelve el resultado tal cual", async () => {
    expect(await submitCircuitoRegistration("argentina-open-2027", input)).toEqual({ ok: true })
    expect(create).toHaveBeenCalledWith("argentina-open-2027", input)
    const closed = { ok: false, error: "La inscripción está cerrada." }
    create.mockResolvedValue(closed)
    expect(await submitCircuitoRegistration("argentina-open-2027", input)).toEqual(closed)
  })

  it("campo trampa completo: contesta ok sin guardar nada", async () => {
    expect(await submitCircuitoRegistration("argentina-open-2027", { ...input, website: "http://spam" })).toEqual({ ok: true })
    expect(allow).not.toHaveBeenCalled()
    expect(create).not.toHaveBeenCalled()
  })

  it("pasado el límite no guarda; el origen va como huella, nunca la dirección", async () => {
    allow.mockResolvedValue(false)
    expect(await submitCircuitoRegistration("argentina-open-2027", input)).toEqual(NOT_SENT)
    expect(create).not.toHaveBeenCalled()
    expect(allow).toHaveBeenCalledWith("circuito-inscripcion", expect.stringMatching(/^[0-9a-f]{64}$/))
  })

  it("una falla inesperada no muestra ni registra los datos", async () => {
    create.mockRejectedValue(new Error(`detalle con ${PHONE}`))
    expect(await submitCircuitoRegistration("argentina-open-2027", input)).toEqual(NOT_SENT)
    expect(JSON.stringify(logged.mock.calls)).not.toContain(PHONE)
  })

  it.each([[undefined], ["x".repeat(101)]])("dirección de torneo inválida: no llega a la base", async (slug) => {
    expect(await submitCircuitoRegistration(slug as string, input)).toEqual(NOT_SENT)
    expect(create).not.toHaveBeenCalled()
  })

  it.each([[null], [undefined], ["texto"]])("contenido inválido (%s): lo rechaza la validación, no explota", async (body) => {
    await submitCircuitoRegistration("argentina-open-2027", body)
    expect(create).toHaveBeenCalledWith("argentina-open-2027", body)
  })
})
