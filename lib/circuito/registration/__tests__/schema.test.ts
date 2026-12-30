import { describe, expect, it } from "vitest"
import { CIRCUITO_CATEGORIES_2027 } from "../../fixedCategories"
import { buildCircuitoRegistrationSchema, REGISTRATION_LIMITS } from "../schema"

const categories = CIRCUITO_CATEGORIES_2027.map((c) => ({ id: c.slug, name: c.name, type: c.type }))
const schema = buildCircuitoRegistrationSchema(categories)

const SEGUNDA = "caballeros-segunda-single"
const TERCERA = "caballeros-tercera-single"
const DOBLES = "caballeros-intermedia-dobles"
const MIXTO = "mixto-segunda-dobles"

const input = (over: Record<string, unknown> = {}) => ({
  playerName: "Salas Martín",
  contactPhone: "11 5555 0142",
  entries: [{ categoryId: SEGUNDA }],
  ...over,
})

function errors(value: unknown): Record<string, string> {
  const result = schema.safeParse(value)
  return result.success ? {} : Object.fromEntries(result.error.issues.map((i) => [i.path.join("."), i.message]).reverse())
}

describe("inscripción del Circuito: datos", () => {
  it("acepta una inscripción completa y ordena los espacios", () => {
    const parsed = schema.parse(input({ playerName: "  Salas   Martín ", contactPhone: " +54 9 (11) 5555-0142 " }))
    expect(parsed).toEqual({
      playerName: "Salas Martín",
      contactPhone: "+54 9 (11) 5555-0142",
      entries: [{ categoryId: SEGUNDA, partnerName: null }],
    })
  })

  it("todos los faltantes salen juntos, con los textos del boceto", () => {
    expect(errors({ playerName: " ", contactPhone: "", entries: [] })).toEqual({
      playerName: "Escribí tu nombre y apellido.",
      contactPhone: "Escribí un número de contacto.",
      entries: "Elegí al menos una categoría.",
    })
    expect(errors({ playerName: "", contactPhone: "123", entries: [{ categoryId: DOBLES, partnerName: "  " }] })).toEqual({
      playerName: "Escribí tu nombre y apellido.",
      contactPhone: "Escribí un número de contacto.",
      "entries.0.partnerName": "Escribí el nombre de tu pareja en Doble Caballeros Intermedia.",
    })
  })

  it("nada que no sea un formulario pasa", () => {
    for (const value of [null, undefined, "x", {}, input({ entries: "x" }), input({ entries: [null] })])
      expect(schema.safeParse(value).success).toBe(false)
    expect(errors({}).playerName).toBe("Escribí tu nombre y apellido.")
  })

  it("el contacto es un número y los textos tienen tope", () => {
    expect(errors(input({ contactPhone: "alguien12345678@mail.com" })).contactPhone).toMatch(/solo números/)
    expect(errors(input({ contactPhone: "1".repeat(31) })).contactPhone).toMatch(/demasiado largo/)
    const long = "a".repeat(REGISTRATION_LIMITS.name + 1)
    expect(errors(input({ playerName: long })).playerName).toMatch(/demasiado largo/)
    expect(errors(input({ entries: [{ categoryId: DOBLES, partnerName: long }] }))["entries.0.partnerName"]).toMatch(/demasiado largo/)
  })

  it("no deja pasar campos de más: el estado y el pago no se pueden mandar", () => {
    const parsed = schema.parse(
      input({ status: "confirmed", paid: true, entries: [{ categoryId: SEGUNDA, status: "confirmed", paid: true }] }),
    )
    expect(Object.keys(parsed).sort()).toEqual(["contactPhone", "entries", "playerName"])
    expect(parsed.entries).toEqual([{ categoryId: SEGUNDA, partnerName: null }])
  })
})

describe("inscripción del Circuito: categorías", () => {
  it("dos de la misma modalidad en un envío, cada dobles con su pareja", () => {
    const entries = [
      { categoryId: SEGUNDA },
      { categoryId: TERCERA },
      { categoryId: DOBLES, partnerName: "Rivas Juan" },
      { categoryId: MIXTO, partnerName: "Ibarra Lucía" },
    ]
    expect(schema.parse(input({ entries })).entries).toEqual([
      { categoryId: SEGUNDA, partnerName: null },
      { categoryId: TERCERA, partnerName: null },
      { categoryId: DOBLES, partnerName: "Rivas Juan" },
      { categoryId: MIXTO, partnerName: "Ibarra Lucía" },
    ])
  })

  it("sin tope: las 18 a la vez", () => {
    const entries = categories.map((c) => ({ categoryId: c.id, partnerName: c.type === "dobles" ? "Rivas Juan" : undefined }))
    expect(schema.parse(input({ entries })).entries).toHaveLength(18)
  })

  it("el compañero es obligatorio en cada dobles, y en single se descarta", () => {
    const entries = [{ categoryId: DOBLES, partnerName: "Rivas Juan" }, { categoryId: MIXTO }]
    expect(errors(input({ entries }))).toEqual({
      "entries.1.partnerName": "Escribí el nombre de tu pareja en Doble Mixto Segunda.",
    })
    expect(schema.parse(input({ entries: [{ categoryId: SEGUNDA, partnerName: "Rivas Juan" }] })).entries[0].partnerName).toBeNull()
  })

  it("rechaza una categoría de otro torneo y una repetida", () => {
    expect(errors(input({ entries: [{ categoryId: "otra" }] }))).toEqual({
      "entries.0.categoryId": "Elegí una categoría de este torneo.",
    })
    expect(errors(input({ entries: [{ categoryId: SEGUNDA }, { categoryId: SEGUNDA }] }))).toEqual({
      "entries.1.categoryId": "Esta categoría está repetida.",
    })
  })
})
