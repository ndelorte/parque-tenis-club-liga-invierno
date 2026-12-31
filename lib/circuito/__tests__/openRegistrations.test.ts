import { describe, expect, it } from "vitest"
import type { PublicAmericano } from "../americanoPages"
import { openRegistration, openRegistrationRows, openRegistrations, registrationHref, registrationStrip } from "../openRegistrations"

const edition = (month: number, over: object = {}) => ({
  id: `e${month}`,
  slug: `torneo-${month}`,
  name: `Torneo ${month}`,
  month,
  year: 2027,
  status: "upcoming" as const,
  registration_open: true,
  ...over,
})

const americano = (date: string, kind: PublicAmericano["kind"], over: Partial<PublicAmericano> = {}): PublicAmericano => ({
  id: `${kind}-${date}`,
  date,
  kind,
  status: "upcoming",
  registration_open: true,
  registration_closes_on: null,
  winner_team: null,
  categories: [{ id: "c1", slug: kind === "single" ? "caballeros-segunda-single" : "caballeros-segunda-dobles" }],
  ...over,
})
const open = (...editions: ReturnType<typeof edition>[]) => openRegistrations(editions, [])

describe("openRegistrations", () => {
  it("las que tienen la inscripción abierta y no terminaron, de la más cercana a la más lejana", () => {
    const editions = [
      edition(1, { id: "2028", year: 2028 }),
      edition(8),
      edition(7),
      edition(6, { status: "active" }),
      edition(5, { status: "finished" }),
      edition(9, { registration_open: false }),
      edition(10, { registration_open: undefined }), // sin la migración 028
    ]
    expect(openRegistrations(editions, []).map((e) => e.id)).toEqual(["e6", "e7", "e8", "2028"])
  })

  it("con los americanos en el medio: el mensual, que solo tiene mes, antes que los de su mes", () => {
    const americanos = [
      americano("2027-04-02", "mixto"),
      americano("2027-03-26", "single"),
      americano("2027-03-24", "doble"),
      americano("2027-03-24", "single"),
      americano("2027-03-01", "single", { registration_open: false }),
      americano("2027-03-02", "single", { status: "finished" }), // publicado no recibe, aunque haya quedado abierta
    ]
    const ids = openRegistrations([edition(4), edition(3), edition(2)], americanos).map((o) => o.id)
    expect(ids).toEqual(["e2", "e3", "doble-2027-03-24", "single-2027-03-24", "single-2027-03-26", "e4", "mixto-2027-04-02"])
    expect(openRegistrations([edition(4), edition(3), edition(2)], [...americanos].reverse()).map((o) => o.id)).toEqual(ids)
  })
})

describe("adónde lleva «Inscribirme»", () => {
  it("ninguna abierta: no hay destino; una: su formulario; más de una: la página para elegir", () => {
    expect(registrationHref([])).toBeNull()
    expect(registrationHref(open(edition(2)))).toBe("/circuito-del-parque/inscripcion/torneo-2")
    expect(registrationHref(open(edition(2), edition(3)))).toBe("/circuito-del-parque/inscripcion")
  })

  it("los americanos cuentan: uno solo va a su formulario; con un mensual, a la página para elegir", () => {
    const one = americano("2027-03-24", "doble", { registration_closes_on: "2027-03-21" })
    const only = openRegistrations([], [one])
    expect(registrationStrip(only, only)).toEqual({
      name: "Americano de dobles",
      detail: "Miércoles 24 de marzo. Cierra el domingo 21 de marzo.",
      href: "/circuito-del-parque/inscripcion/americano/doble-24-marzo-2027",
    })
    expect(registrationHref(openRegistrations([edition(5)], [one]))).toBe("/circuito-del-parque/inscripcion")
  })

  it("la franja anuncia la primera y el botón cuenta todas", () => {
    expect(registrationStrip(open(edition(7)), open(edition(6), edition(7)))).toEqual({
      name: "Torneo 7",
      detail: "Julio 2027, Grand Slam",
      href: "/circuito-del-parque/inscripcion",
    })
    expect(registrationStrip([], open(edition(6)))).toBeNull()
  })
})

it("filas de la página con todas: mes, torneo y enlace a su formulario, sin fecha de cierre", () => {
  expect(openRegistrationRows(open(edition(2)))).toEqual([
    {
      id: "e2",
      when: "Febrero",
      name: "Torneo 2",
      detail: "Torneo mensual",
      href: "/circuito-del-parque/inscripcion/torneo-2",
    },
  ])
})

it("con fecha de cierre cargada la muestran la fila y la franja; no cierra nada: una fecha pasada sigue abierta", () => {
  const closing = edition(2, { registration_closes_on: "2027-01-29" })
  expect(openRegistrationRows(open(closing))[0].detail).toBe("Torneo mensual. Cierra el viernes 29 de enero.")
  expect(registrationStrip(open(closing), open(closing))?.detail).toBe("Febrero 2027. Cierra el viernes 29 de enero.")
  expect(open(edition(2, { registration_closes_on: "2020-01-01" }))).toHaveLength(1)
})

it("filas de los americanos: el día, la modalidad de sus categorías y si es en pareja", () => {
  const rows = openRegistrationRows(openRegistrations([], [americano("2027-03-24", "doble"), americano("2027-03-26", "single"), americano("2027-04-02", "mixto")]))
  expect(rows.map(({ when, name, detail }) => [when, name, detail])).toEqual([
    ["24 de marzo", "Americano de dobles", "Doble caballeros, en pareja. Suma puntos para el Ranking."],
    ["26 de marzo", "Americano de single", "Single caballeros. Suma puntos para el Ranking."],
    ["2 de abril", "Americano mixto", "Doble mixto, en pareja. Suma puntos para el Ranking."],
  ])
})

describe("openRegistration", () => {
  const viewed = edition(6, { status: "active", registration_open: false })
  const next = edition(7, { name: "Wimbledon" })

  it("con el torneo en juego, el próximo con inscripción abierta", () => {
    const later = { ...next, id: "e1", name: "Australia Open", month: 1, year: 2028 }
    expect(openRegistration(viewed, "active", [viewed, later, next], [])).toEqual({
      name: "Wimbledon",
      detail: "Julio 2027, Grand Slam",
      href: "/circuito-del-parque/inscripcion", // hay dos abiertas
    })
    expect(openRegistration(viewed, "active", [{ ...next, month: 8 }], [])?.detail).toBe("Agosto 2027")
  })

  it("con una sola abierta, el botón va directo a su formulario; la del que se está jugando también cuenta", () => {
    expect(openRegistration(viewed, "active", [viewed, next], [])?.href).toBe("/circuito-del-parque/inscripcion/torneo-7")
    const both = openRegistration(viewed, "active", [{ ...viewed, registration_open: true }, next], [])
    expect(both).toMatchObject({ name: "Wimbledon", href: "/circuito-del-parque/inscripcion" })
  })

  it("sin franja si no está en juego, si es el mismo torneo o si la inscripción está cerrada", () => {
    expect(openRegistration(viewed, "finished", [next], [])).toBeNull()
    expect(openRegistration(viewed, "upcoming", [next], [])).toBeNull()
    expect(openRegistration(viewed, "active", [{ ...viewed, registration_open: true }], [])).toBeNull()
    // Sin la migración 028 la columna no viene.
    expect(openRegistration(viewed, "active", [{ ...next, registration_open: undefined }], [])).toBeNull()
    expect(openRegistration(viewed, "active", [{ ...next, status: "finished" }], [])).toBeNull()
  })
})
