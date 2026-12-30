import { describe, expect, it } from "vitest"
import { dateParts, isDateOnly } from "../dateOnly"

describe("fechas sin hora", () => {
  it("día de la semana y mes, sin correrse por la zona horaria", () => {
    expect(dateParts("2027-01-29")).toEqual({ day: 29, month: "enero", weekday: "Viernes", year: 2027 })
    expect(dateParts("2027-03-01")).toMatchObject({ day: 1, month: "marzo", weekday: "Lunes" })
  })

  it("rechaza lo que no es una fecha real", () => {
    expect(["2027-01-29", "2028-02-29"].every(isDateOnly)).toBe(true)
    for (const bad of ["2027-02-30", "2027-13-01", "29/01/2027", "2027-1-9", "", "2027-01-29T10:00"]) expect(isDateOnly(bad), bad).toBe(false)
  })
})
