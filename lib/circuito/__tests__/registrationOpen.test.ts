import { describe, expect, it } from "vitest"
import { isCircuitoRegistrationOpen, registrationClosesText } from "../registrationOpen"

describe("isCircuitoRegistrationOpen", () => {
  it("solo con la marca en true; sin la columna (migración 028 sin correr), cerrada", () => {
    expect(isCircuitoRegistrationOpen({ registration_open: true })).toBe(true)
    expect(isCircuitoRegistrationOpen({ registration_open: false })).toBe(false)
    expect(isCircuitoRegistrationOpen({ registration_open: null })).toBe(false)
    expect(isCircuitoRegistrationOpen({})).toBe(false)
  })
})

describe("registrationClosesText", () => {
  it("dice el día; sin fecha, o sin la columna (migración 031 sin correr), nada", () => {
    expect(registrationClosesText({ registration_closes_on: "2027-01-29" })).toBe("Cierra el viernes 29 de enero")
    expect(registrationClosesText({ registration_closes_on: null })).toBeNull()
    expect(registrationClosesText({})).toBeNull()
  })
})
