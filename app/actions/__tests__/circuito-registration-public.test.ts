import { beforeEach, describe, expect, it, vi } from "vitest"

const create = vi.hoisted(() => vi.fn())
const allow = vi.hoisted(() => vi.fn())
vi.mock("@/lib/data/circuito/registrations", () => ({ createCircuitoRegistration: create }))
vi.mock("@/lib/data/circuito/submissionLimit", () => ({ allowSubmission: allow }))
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": "203.0.113.7" }) }))

import { submitCircuitoRegistration } from "../circuito-registration-public"

const target = { type: "monthly" as const, slug: "argentina-open-2027" }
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
    expect(await submitCircuitoRegistration(target, input)).toEqual({ ok: true })
    expect(create).toHaveBeenCalledWith(target, input)
    const closed = { ok: false, error: "La inscripción está cerrada." }
    create.mockResolvedValue(closed)
    expect(await submitCircuitoRegistration(target, input)).toEqual(closed)
  })

  it("campo trampa completo: contesta ok sin guardar nada", async () => {
    expect(await submitCircuitoRegistration(target, { ...input, website: "http://spam" })).toEqual({ ok: true })
    expect(allow).not.toHaveBeenCalled()
    expect(create).not.toHaveBeenCalled()
  })

  it("pasado el límite no guarda; el origen va como huella, nunca la dirección", async () => {
    allow.mockResolvedValue(false)
    expect(await submitCircuitoRegistration(target, input)).toEqual(NOT_SENT)
    expect(create).not.toHaveBeenCalled()
    expect(allow).toHaveBeenCalledWith("circuito-inscripcion", expect.stringMatching(/^[0-9a-f]{64}$/))
  })

  it("una falla inesperada no muestra ni registra los datos", async () => {
    create.mockRejectedValue(new Error(`detalle con ${PHONE}`))
    expect(await submitCircuitoRegistration(target, input)).toEqual(NOT_SENT)
    expect(JSON.stringify(logged.mock.calls)).not.toContain(PHONE)
  })

  it("a un americano, por el mismo camino y con el mismo límite", async () => {
    const americano = { type: "americano" as const, slug: "doble-24-marzo-2027" }
    expect(await submitCircuitoRegistration({ ...americano, extra: "x" } as typeof americano, input)).toEqual({ ok: true })
    expect(create).toHaveBeenCalledWith(americano, input)
    expect(allow).toHaveBeenCalledWith("circuito-inscripcion", expect.any(String))
  })

  it.each([
    [undefined],
    [null],
    ["argentina-open-2027"],
    [{ type: "monthly" }],
    [{ type: "monthly", slug: "x".repeat(101) }],
    [{ type: "liga", slug: "argentina-open-2027" }],
  ])("destino inválido (%o): no llega a la base", async (wrong) => {
    expect(await submitCircuitoRegistration(wrong as typeof target, input)).toEqual(NOT_SENT)
    expect(create).not.toHaveBeenCalled()
  })

  it.each([[null], [undefined], ["texto"]])("contenido inválido (%s): lo rechaza la validación, no explota", async (body) => {
    await submitCircuitoRegistration(target, body)
    expect(create).toHaveBeenCalledWith(target, body)
  })
})
