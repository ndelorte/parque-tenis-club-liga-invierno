import { describe, expect, it } from "vitest"
import { isCircuitoRegistrationOpen } from "../registrationOpen"

describe("isCircuitoRegistrationOpen", () => {
  it("solo con la marca en true; sin la columna (migración 028 sin correr), cerrada", () => {
    expect(isCircuitoRegistrationOpen({ registration_open: true })).toBe(true)
    expect(isCircuitoRegistrationOpen({ registration_open: false })).toBe(false)
    expect(isCircuitoRegistrationOpen({ registration_open: null })).toBe(false)
    expect(isCircuitoRegistrationOpen({})).toBe(false)
  })
})
