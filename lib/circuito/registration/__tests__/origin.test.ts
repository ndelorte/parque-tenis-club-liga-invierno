import { expect, it } from "vitest"
import { clientAddress, originHash } from "../origin"

it("toma la dirección de quien se conecta y nunca queda sin origen", () => {
  expect(clientAddress(new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1", "x-real-ip": "10.0.0.1" }))).toBe("203.0.113.7")
  expect(clientAddress(new Headers({ "x-real-ip": "203.0.113.7" }))).toBe("203.0.113.7")
  expect(clientAddress(new Headers())).toBe("desconocido")
})

it("la huella es estable, distinta por origen y por clave, y no contiene la dirección", () => {
  const hash = originHash("203.0.113.7", "clave")
  expect(hash).toMatch(/^[0-9a-f]{64}$/) // el largo que pide la migración 030
  expect(originHash("203.0.113.7", "clave")).toBe(hash)
  expect(originHash("203.0.113.8", "clave")).not.toBe(hash)
  expect(originHash("203.0.113.7", "otra")).not.toBe(hash)
})
