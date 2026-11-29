/* eslint-disable @typescript-eslint/no-explicit-any -- cliente simulado mínimo */
import { describe, it, expect } from "vitest"
import { fetchActivePlayers } from "../fetchActivePlayers"

function clientWith(total: number, failAtPage?: number) {
  const calls: Array<[number, number]> = []
  const all = Array.from({ length: total }, (_, i) => ({ id: `p${String(i).padStart(5, "0")}`, display_name: `Jugador ${i}` }))
  const client = {
    from: () => ({
      select: () => ({
        eq: () => ({
          order: () => ({
            range: (from: number, to: number) => {
              calls.push([from, to])
              if (failAtPage !== undefined && calls.length === failAtPage) return Promise.resolve({ data: null, error: { message: "boom" } })
              return Promise.resolve({ data: all.slice(from, to + 1), error: null })
            },
          }),
        }),
      }),
    }),
  } as any
  return { client, calls }
}

describe("fetchActivePlayers", () => {
  it("trae todas las filas aunque pasen de 1000", async () => {
    const { client, calls } = clientWith(2500)
    const rows = await fetchActivePlayers(client)
    expect(rows).toHaveLength(2500)
    expect(calls).toEqual([[0, 999], [1000, 1999], [2000, 2999]])
  })
  it("con menos de una página hace una sola consulta", async () => {
    const { client, calls } = clientWith(10)
    expect(await fetchActivePlayers(client)).toHaveLength(10)
    expect(calls).toHaveLength(1)
  })
  it("si falla una página lanza en vez de devolver una lista corta", async () => {
    const { client } = clientWith(2500, 2)
    await expect(fetchActivePlayers(client)).rejects.toThrow("boom")
  })
})
