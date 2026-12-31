import { describe, expect, it } from "vitest"
import { CIRCUITO_CATEGORIES_2027, CIRCUITO_FIXED_CATEGORIES } from "../../fixedCategories"
import { categoryTexts, groupCategories, toFormErrors, toRegistrationInput, validateRegistration } from "../form"

const withIds = (list: typeof CIRCUITO_CATEGORIES_2027) => list.map((c) => ({ ...c, id: c.slug }))
const categories = withIds(CIRCUITO_CATEGORIES_2027)
const groups = groupCategories(categories, 2027)
const shape = (g: typeof groups) => g.map(({ title, options }) => [title, ...options.map((o) => o.label)])

describe("groupCategories", () => {
  it("2027: las 18 por modalidad, en el orden fijo aunque lleguen desordenadas", () => {
    expect(shape(groupCategories([...categories].reverse(), 2027))).toEqual([
      ["Single Caballeros", "Primera", "Intermedia", "Segunda", "Tercera"],
      ["Single Caballeros +50", "Primera", "Segunda"],
      ["Single Damas", "Primera", "Intermedia", "Segunda"],
      ["Doble Caballeros", "Primera", "Intermedia", "Segunda"],
      ["Doble Damas", "Primera", "Intermedia", "Segunda"],
      ["Doble Mixto", "Primera", "Intermedia", "Segunda"],
    ])
    expect(groups[3].options[1]).toEqual({
      id: "caballeros-intermedia-dobles",
      label: "Intermedia",
      fullName: "Doble Caballeros Intermedia",
      isDoubles: true,
    })
  })

  it("las que no terminan en un nivel (2026 o agregadas a mano) no se pierden", () => {
    const extra = [
      { id: "x", name: "Juveniles", slug: "juveniles-single", type: "single" as const },
      { id: "y", name: "Libre", slug: "libre-dobles", type: "dobles" as const },
    ]
    const shown = groupCategories([...withIds(CIRCUITO_FIXED_CATEGORIES), ...extra], 2026)
    expect(shown.flatMap((g) => g.options)).toHaveLength(15)
    expect(shape(shown)).toContainEqual(["Single", "Caballeros +50", "Juveniles"])
    expect(shape(shown)).toContainEqual(["Doble", "Libre"])
  })
})

describe("categoryTexts", () => {
  const single = { type: "single" } as const
  const pair = { type: "dobles" } as const

  it("según a qué se inscribe: en un americano de parejas dice que se juega de a dos", () => {
    expect(categoryTexts({ type: "monthly" }, [single, pair])).toEqual({
      legend: "Categorías",
      intro: "Podés anotarte en todas las que quieras.",
      pairs: "En dobles alcanza con que se anote uno de los dos.",
    })
    expect(categoryTexts({ type: "americano" }, [pair, pair])).toMatchObject({
      legend: "Categoría y pareja",
      pairs: "El americano se juega siempre en pareja: alcanza con que se anote uno de los dos.",
    })
    expect(categoryTexts({ type: "americano" }, [single])).toEqual({ legend: "Categoría", intro: null, pairs: null })
    expect(categoryTexts({ type: "americano" }, [single, single]).legend).toBe("Categorías")
  })
})

describe("envío y errores", () => {
  const values = {
    playerName: "Salas Martín",
    contactPhone: "11 5555 0142",
    // En otro orden que el de pantalla, y dos de la misma modalidad.
    selected: ["mixto-segunda-dobles", "caballeros-tercera-single", "caballeros-segunda-single"],
    partners: { "mixto-segunda-dobles": "Ibarra Lucía", "damas-primera-dobles": "De una que se desmarcó" },
  }

  it("manda todas las marcadas en el orden en que se ven, con pareja solo en dobles", () => {
    const input = toRegistrationInput(values, groups)
    expect(input.entries).toEqual([
      { categoryId: "caballeros-segunda-single", partnerName: null },
      { categoryId: "caballeros-tercera-single", partnerName: null },
      { categoryId: "mixto-segunda-dobles", partnerName: "Ibarra Lucía" },
    ])
    expect(validateRegistration(input, categories)).toEqual({})
  })

  it("con faltantes, un error por campo y en el orden de la pantalla", () => {
    const input = toRegistrationInput(
      { playerName: " ", contactPhone: "123", selected: ["caballeros-segunda-single", "caballeros-intermedia-dobles"], partners: {} },
      groups,
    )
    expect(toFormErrors(validateRegistration(input, categories), input.entries)).toEqual([
      { field: "playerName", message: "Escribí tu nombre y apellido." },
      { field: "contactPhone", message: "Escribí un número de contacto." },
      {
        field: "partner:caballeros-intermedia-dobles",
        message: "Escribí el nombre de tu pareja en Doble Caballeros Intermedia.",
      },
    ])
  })

  it("sin categorías, o si el servidor rechaza una, el error va en Categorías", () => {
    const input = toRegistrationInput({ ...values, selected: [] }, groups)
    expect(toFormErrors(validateRegistration(input, categories), input.entries)).toEqual([
      { field: "categories", message: "Elegí al menos una categoría." },
    ])
    const rejected = { "entries.1.categoryId": "Elegí una categoría de este torneo." }
    expect(toFormErrors(rejected, [{ categoryId: "a" }, { categoryId: "b" }])).toEqual([
      { field: "categories", message: "Elegí una categoría de este torneo." },
    ])
  })
})
