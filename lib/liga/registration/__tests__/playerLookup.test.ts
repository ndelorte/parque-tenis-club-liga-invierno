import { describe, expect, it } from "vitest"
import {
  buildFillPatch,
  classifyLookupQuery,
  dniFillReplacesTypedName,
  fillReplacesTypedBirthDate,
  findRepeatedPlayers,
  formatDni,
  homonymHints,
  nameFillReplacesTypedDni,
  LOOKUP_LIMIT,
  matchPlayersByText,
  toLookupPlayer,
  type LookupPlayer,
  type LookupPlayerRow,
} from "../playerLookup"

const row = (id: string, display: string, first: string | null = null, last: string | null = null): LookupPlayerRow => ({
  id,
  display_name: display,
  first_name: first,
  last_name: last,
})

const perez: LookupPlayer = { id: "1", firstName: "Juan", lastName: "Pérez", displayName: "Pérez Juan", dni: "12345678", birthDate: "1990-05-04" }
const sinDatos: LookupPlayer = { id: "2", firstName: "María", lastName: "Gómez", displayName: "Gómez María", dni: null, birthDate: null }
const empty = { firstName: "", lastName: "", dni: "", birthDate: "" }

describe("classifyLookupQuery", () => {
  it("texto desde 2 caracteres", () => {
    expect(classifyLookupQuery("Pe")).toEqual({ kind: "text", text: "Pe" })
    expect(classifyLookupQuery("  perez   juan ")).toEqual({ kind: "text", text: "perez juan" })
  })
  it("menos de 2 caracteres no consulta", () => {
    expect(classifyLookupQuery("")).toBeNull()
    expect(classifyLookupQuery(" a ")).toBeNull()
  })
  it("un DNI completo (7 u 8 dígitos, con o sin puntos) es búsqueda por DNI", () => {
    expect(classifyLookupQuery("12345678")).toEqual({ kind: "dni", dni: "12345678" })
    expect(classifyLookupQuery("12.345.678")).toEqual({ kind: "dni", dni: "12345678" })
    expect(classifyLookupQuery("1234567")).toEqual({ kind: "dni", dni: "1234567" })
  })
  it("un DNI incompleto o de más es texto, no DNI", () => {
    expect(classifyLookupQuery("123456")).toEqual({ kind: "text", text: "123456" })
    expect(classifyLookupQuery("123456789")).toEqual({ kind: "text", text: "123456789" })
  })
})

describe("formatDni", () => {
  it("separa los miles", () => {
    expect(formatDni("12345678")).toBe("12.345.678")
    expect(formatDni("1234567")).toBe("1.234.567")
  })
})

describe("toLookupPlayer", () => {
  it("usa nombre y apellido de la base y el DNI normalizado", () => {
    const p = toLookupPlayer(row("1", "Pérez Juan", "Juan", "Pérez"), { dni: "12345678", birth_date: "1990-05-04" })
    expect(p).toEqual(perez)
  })
  it("sin datos privados: DNI y fecha en null", () => {
    const p = toLookupPlayer(row("2", "Gómez María", "María", "Gómez"), null)
    expect(p.dni).toBeNull()
    expect(p.birthDate).toBeNull()
  })
  it("sin apellido separado deja el nombre completo en Nombre y el apellido vacío", () => {
    const p = toLookupPlayer(row("3", "Lopez Ana", "Lopez Ana", ""), null)
    expect(p.firstName).toBe("Lopez Ana")
    expect(p.lastName).toBe("")
  })
})

describe("matchPlayersByText", () => {
  const rows = [
    row("1", "Pérez Juan", "Juan", "Pérez"),
    row("2", "Gómez María", "María", "Gómez"),
    row("3", "Pereyra Pedro", "Pedro", "Pereyra"),
    row("4", "Juarez Perez Luis", "Luis", "Juarez Perez"),
    row("5", "Esperanza Ana", "Ana", "Esperanza"),
  ]
  it("sin distinguir mayúsculas ni tildes", () => {
    expect(matchPlayersByText(rows, "gomez").map((r) => r.id)).toEqual(["2"])
    expect(matchPlayersByText(rows, "PÉREZ").map((r) => r.id)).toContain("1")
  })
  it("en cualquier orden de nombre y apellido", () => {
    expect(matchPlayersByText(rows, "juan perez").map((r) => r.id)).toEqual(["1"])
    expect(matchPlayersByText(rows, "perez juan").map((r) => r.id)).toEqual(["1"])
  })
  it("primero los que empiezan con lo escrito", () => {
    // "Esperanza" contiene "per" en el medio: va al final aunque sea la primera por orden alfabético.
    expect(matchPlayersByText(rows, "per").map((r) => r.id)).toEqual(["4", "3", "1", "5"])
    expect(matchPlayersByText(rows, "erez").map((r) => r.id)).toEqual(["4", "1"])
  })
  it("como mucho 8", () => {
    const many = Array.from({ length: 30 }, (_, i) => row(`p${i}`, `Garcia Jugador${String(i).padStart(2, "0")}`))
    expect(matchPlayersByText(many, "garcia")).toHaveLength(LOOKUP_LIMIT)
    expect(matchPlayersByText(many, "garcia", 3)).toHaveLength(3)
  })
  it("sin coincidencias devuelve vacío", () => {
    expect(matchPlayersByText(rows, "zzz")).toEqual([])
  })
})

describe("buildFillPatch", () => {
  it("por nombre: completa todo con la base", () => {
    expect(buildFillPatch(perez, { firstName: "Jua", lastName: "", dni: "999", birthDate: "2000-01-01" }, "name")).toEqual({
      firstName: "Juan",
      lastName: "Pérez",
      dni: "12345678",
      birthDate: "1990-05-04",
    })
  })
  it("por nombre: un dato que la base no tiene no borra lo escrito (DNI y fecha)", () => {
    expect(buildFillPatch(sinDatos, { firstName: "Mar", lastName: "", dni: "40111222", birthDate: "2001-02-03" }, "name")).toEqual({
      firstName: "María",
      lastName: "Gómez",
      dni: "40111222",
      birthDate: "2001-02-03",
    })
  })
  it("por nombre: si la base no tiene datos y no hay nada escrito, queda vacío", () => {
    expect(buildFillPatch(sinDatos, empty, "name")).toEqual({ firstName: "María", lastName: "Gómez", dni: "", birthDate: "" })
  })
  it("por nombre: si la base no tiene apellido separado, no borra el apellido escrito", () => {
    const legacy = { ...sinDatos, firstName: "Lopez Ana", lastName: "" }
    expect(buildFillPatch(legacy, { ...empty, lastName: "Lopez" }, "name").lastName).toBe("Lopez")
    expect(buildFillPatch(legacy, empty, "name").lastName).toBe("")
  })
  it("sin apellido separado: saca del nombre las palabras del apellido ya escrito", () => {
    const legacy = { ...sinDatos, firstName: "Lopez Ana", lastName: "" }
    expect(buildFillPatch(legacy, { ...empty, lastName: "Lopez" }, "name")).toMatchObject({ firstName: "Ana", lastName: "Lopez" })
    expect(buildFillPatch(legacy, { ...empty, lastName: "lópez" }, "dni")).toMatchObject({ firstName: "Ana", lastName: "lópez" })
    const two = { ...sinDatos, firstName: "De La Vega Ana", lastName: "" }
    expect(buildFillPatch(two, { ...empty, lastName: "De la Vega" }, "name").firstName).toBe("Ana")
  })
  it("sin apellido separado: si el apellido escrito no es parte del nombre, lo deja como está", () => {
    const legacy = { ...sinDatos, firstName: "Lopez Ana", lastName: "" }
    expect(buildFillPatch(legacy, { ...empty, lastName: "Perez" }, "name").firstName).toBe("Lopez Ana")
    // si el apellido escrito es todo el nombre, no queda vacío
    expect(buildFillPatch({ ...legacy, firstName: "Lopez" }, { ...empty, lastName: "Lopez" }, "name").firstName).toBe("Lopez")
  })
  it("por nombre: el DNI y la fecha de la base pisan lo escrito", () => {
    expect(buildFillPatch(perez, { firstName: "Jua", lastName: "", dni: "999", birthDate: "2000-01-01" }, "name")).toMatchObject({
      dni: "12345678",
      birthDate: "1990-05-04",
    })
  })
  it("por DNI: conserva el DNI escrito y completa el nombre", () => {
    expect(buildFillPatch(perez, { firstName: "", lastName: "", dni: "12.345.678", birthDate: "" }, "dni")).toEqual({
      firstName: "Juan",
      lastName: "Pérez",
      dni: "12.345.678",
      birthDate: "1990-05-04",
    })
  })
  it("por DNI: la fecha escrita se mantiene si la base no tiene una", () => {
    const p = { ...perez, birthDate: null }
    expect(buildFillPatch(p, { firstName: "", lastName: "", dni: "12345678", birthDate: "1991-01-01" }, "dni").birthDate).toBe("1991-01-01")
  })
  it("por DNI: si la base no tiene apellido, no borra el escrito", () => {
    const legacy = { ...perez, firstName: "Lopez Ana", lastName: "" }
    expect(buildFillPatch(legacy, { firstName: "", lastName: "Lopez", dni: "12345678", birthDate: "" }, "dni").lastName).toBe("Lopez")
  })
})

describe("dniFillReplacesTypedName", () => {
  it("sin nada escrito no pisa nada", () => {
    expect(dniFillReplacesTypedName(perez, empty)).toBe(false)
  })
  it("el mismo nombre (otro orden, sin tildes) no cuenta como pisar", () => {
    expect(dniFillReplacesTypedName(perez, { ...empty, firstName: "juan", lastName: "perez" })).toBe(false)
  })
  it("otro nombre escrito sí se pisaría", () => {
    expect(dniFillReplacesTypedName(perez, { ...empty, firstName: "Pedro", lastName: "Gómez" })).toBe(true)
  })
})

describe("findRepeatedPlayers", () => {
  it("avisa en la fila posterior con el mismo DNI (con o sin puntos)", () => {
    expect(
      findRepeatedPlayers([
        { dni: "12345678", playerId: null },
        { dni: "30111222", playerId: null },
        { dni: "12.345.678", playerId: null },
      ]),
    ).toEqual([null, null, 0])
  })
  it("avisa con el mismo jugador de la base aunque no tenga DNI cargado", () => {
    expect(
      findRepeatedPlayers([
        { dni: "", playerId: "p1" },
        { dni: "", playerId: "p1" },
      ]),
    ).toEqual([null, 0])
  })
  it("los DNI incompletos o vacíos no cuentan como repetidos", () => {
    expect(
      findRepeatedPlayers([
        { dni: "", playerId: null },
        { dni: "", playerId: null },
        { dni: "123", playerId: null },
        { dni: "123", playerId: null },
      ]),
    ).toEqual([null, null, null, null])
  })
  it("jugadores distintos no se avisan", () => {
    expect(
      findRepeatedPlayers([
        { dni: "12345678", playerId: "a" },
        { dni: "87654321", playerId: "b" },
      ]),
    ).toEqual([null, null])
  })
})

describe("nameFillReplacesTypedDni", () => {
  it("avisa si la base tiene un DNI válido distinto de uno válido ya escrito", () => {
    expect(nameFillReplacesTypedDni(perez, { ...empty, dni: "30111222" })).toBe(true)
  })
  it("no avisa si es el mismo DNI (con o sin puntos)", () => {
    expect(nameFillReplacesTypedDni(perez, { ...empty, dni: "12.345.678" })).toBe(false)
  })
  it("no avisa si no hay DNI escrito, es inválido o la base no tiene", () => {
    expect(nameFillReplacesTypedDni(perez, empty)).toBe(false)
    expect(nameFillReplacesTypedDni(perez, { ...empty, dni: "123" })).toBe(false)
    expect(nameFillReplacesTypedDni(sinDatos, { ...empty, dni: "30111222" })).toBe(false)
  })
})

describe("homonymHints", () => {
  const twin = (id: string, display = "Gómez María", dni: string | null = null): LookupPlayer => ({
    id,
    firstName: "María",
    lastName: "Gómez",
    displayName: display,
    dni,
    birthDate: null,
  })
  it("numera las fichas idénticas sin DNI", () => {
    expect(homonymHints([twin("1"), perez, twin("2"), twin("3", "gomez maria")])).toEqual(["ficha 1 de 3", null, "ficha 2 de 3", "ficha 3 de 3"])
  })
  it("con DNI cargado ya se distinguen: sin dato extra", () => {
    expect(homonymHints([twin("1", "Gómez María", "11111111"), twin("2")])).toEqual([null, null])
  })
  it("sin homónimos no agrega nada", () => {
    expect(homonymHints([perez, sinDatos])).toEqual([null, null])
  })
})

describe("fillReplacesTypedBirthDate", () => {
  it("avisa si la base tiene una fecha válida distinta de una ya escrita", () => {
    expect(fillReplacesTypedBirthDate(perez, { ...empty, birthDate: "1991-01-01" })).toBe(true)
  })
  it("no avisa si es la misma, si no hay fecha escrita o si la base no tiene", () => {
    expect(fillReplacesTypedBirthDate(perez, { ...empty, birthDate: "1990-05-04" })).toBe(false)
    expect(fillReplacesTypedBirthDate(perez, empty)).toBe(false)
    expect(fillReplacesTypedBirthDate(sinDatos, { ...empty, birthDate: "1991-01-01" })).toBe(false)
  })
})
