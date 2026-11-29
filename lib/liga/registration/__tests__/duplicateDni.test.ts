/* eslint-disable @typescript-eslint/no-explicit-any -- cliente simulado mínimo */
import { describe, it, expect } from "vitest"
import { hasLiveRegistrationWithDni } from "../duplicateDni"

function client(result: { data: unknown[] | null; error: { message: string } | null }) {
  const calls: Array<[string, ...unknown[]]> = []
  const q: any = new Proxy(
    {},
    {
      get: (_t, method: string) => {
        if (method === "then") return (res: (v: unknown) => unknown) => Promise.resolve(result).then(res)
        return (...args: unknown[]) => (calls.push([method, ...args]), q)
      },
    },
  )
  return { client: { from: (t: string) => (calls.push(["from", t]), q) } as any, calls }
}

describe("hasLiveRegistrationWithDni", () => {
  it("true si hay una solicitud viva con alguno de los DNI", async () => {
    const { client: c } = client({ data: [{ id: "x" }], error: null })
    expect(await hasLiveRegistrationWithDni(c, "t1", "c1", ["12.345.678", "23456789"])).toBe(true)
  })

  it("false si no hay; limpia los DNI y filtra por edición, categoría y estados vivos", async () => {
    const { client: c, calls } = client({ data: [], error: null })
    expect(await hasLiveRegistrationWithDni(c, "t1", "c1", ["12.345.678", "12345678", "23-456-789"])).toBe(false)
    expect(calls).toContainEqual(["in", "dni", ["12345678", "23456789"]])
    expect(calls).toContainEqual(["eq", "liga_registrations.tournament_id", "t1"])
    expect(calls).toContainEqual(["eq", "liga_registrations.category_id", "c1"])
    expect(calls).toContainEqual(["in", "liga_registrations.status", ["pending", "approved"]])
  })

  it('"error" si falla la consulta, y no consulta sin DNI', async () => {
    expect(await hasLiveRegistrationWithDni(client({ data: null, error: { message: "x" } }).client, "t", "c", ["12345678"])).toBe("error")
    const { client: c, calls } = client({ data: [], error: null })
    expect(await hasLiveRegistrationWithDni(c, "t", "c", [])).toBe(false)
    expect(calls).toHaveLength(0)
  })
})
