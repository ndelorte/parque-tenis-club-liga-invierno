import { describe, expect, it } from "vitest"
import { openRegistrationRows, openRegistrations, registrationHref, registrationStrip } from "../openRegistrations"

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
    expect(openRegistrations(editions).map((e) => e.id)).toEqual(["e6", "e7", "e8", "2028"])
  })
})

describe("adónde lleva «Inscribirme»", () => {
  it("ninguna abierta: no hay destino; una: su formulario; más de una: la página para elegir", () => {
    expect(registrationHref([])).toBeNull()
    expect(registrationHref([edition(2)])).toBe("/circuito-del-parque/inscripcion/torneo-2")
    expect(registrationHref([edition(2), edition(3)])).toBe("/circuito-del-parque/inscripcion")
  })

  it("la franja anuncia la primera y el botón cuenta todas", () => {
    expect(registrationStrip([edition(7)], [edition(6), edition(7)])).toEqual({
      name: "Torneo 7",
      detail: "Julio 2027, Grand Slam",
      href: "/circuito-del-parque/inscripcion",
    })
    expect(registrationStrip([], [edition(6)])).toBeNull()
  })
})

it("filas de la página con todas: mes, torneo y enlace a su formulario, sin fecha de cierre", () => {
  expect(openRegistrationRows([edition(2)])).toEqual([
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
  expect(openRegistrationRows([closing])[0].detail).toBe("Torneo mensual. Cierra el viernes 29 de enero.")
  expect(registrationStrip([closing], [closing])?.detail).toBe("Febrero 2027. Cierra el viernes 29 de enero.")
  expect(openRegistrations([edition(2, { registration_closes_on: "2020-01-01" })])).toHaveLength(1)
})
