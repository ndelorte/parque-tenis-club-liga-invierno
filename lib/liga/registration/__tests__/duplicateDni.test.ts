/* eslint-disable @typescript-eslint/no-explicit-any -- cliente simulado mínimo */
import { describe, it, expect } from "vitest"
import { hasLiveRegistrationWithDni } from "../duplicateDni"

type Result = { data: unknown[] | null; error: { message: string } | null }

// Cliente simulado: cada tabla responde lo suyo y se registran las llamadas
// (tabla + método + argumentos) para comprobar los filtros.
function client(byTable: Partial<Record<string, Result>>) {
  const calls: Array<[string, string, ...unknown[]]> = []
  const make = (table: string): any =>
    new Proxy(
      {},
      {
        get: (_t, method: string) => {
          if (method === "then") {
            const result = byTable[table] ?? { data: [], error: null }
            return (res: (v: unknown) => unknown) => Promise.resolve(result).then(res)
          }
          return (...args: unknown[]) => (calls.push([table, method, ...args]), make(table))
        },
      },
    )
  return { client: { from: (t: string) => make(t) } as any, calls }
}

const none: Result = { data: [], error: null }
const failing: Result = { data: null, error: { message: "x" } }

describe("hasLiveRegistrationWithDni", () => {
  it("sin DNI no consulta", async () => {
    const { client: c, calls } = client({})
    expect(await hasLiveRegistrationWithDni(c, "t", "c", [])).toBe(false)
    expect(calls).toHaveLength(0)
  })

  it("pendiente: true si hay una solicitud pendiente con alguno de los DNI; limpia los DNI y filtra por edición y categoría", async () => {
    const { client: c, calls } = client({ liga_registration_players: { data: [{ id: "x" }], error: null }, player_private: none })
    expect(await hasLiveRegistrationWithDni(c, "t1", "c1", ["12.345.678", "12345678", "23-456-789"])).toBe(true)
    expect(calls).toContainEqual(["liga_registration_players", "in", "dni", ["12345678", "23456789"]])
    expect(calls).toContainEqual(["liga_registration_players", "eq", "liga_registrations.tournament_id", "t1"])
    expect(calls).toContainEqual(["liga_registration_players", "eq", "liga_registrations.category_id", "c1"])
    expect(calls).toContainEqual(["liga_registration_players", "eq", "liga_registrations.status", "pending"])
  })

  it("aprobado: un DNI que ya está en el plantel activo de un equipo activo de la categoría bloquea", async () => {
    const { client: c, calls } = client({
      liga_registration_players: none,
      player_private: { data: [{ player_id: "p1" }], error: null },
      team_players: { data: [{ id: "tp1" }], error: null },
    })
    expect(await hasLiveRegistrationWithDni(c, "t1", "c1", ["12345678"])).toBe(true)
    expect(calls).toContainEqual(["player_private", "in", "dni", ["12345678"]])
    expect(calls).toContainEqual(["team_players", "in", "player_id", ["p1"]])
    expect(calls).toContainEqual(["team_players", "eq", "active", true])
    expect(calls).toContainEqual(["team_players", "eq", "teams.category_id", "c1"])
    expect(calls).toContainEqual(["team_players", "eq", "teams.active", true])
  })

  it("aprobado: quien ya fue dado de baja del plantel (o su equipo no está activo) no bloquea aunque la solicitud siga aprobada", async () => {
    // Las bajas no tocan liga_registration_players: la solicitud ya no se mira para aprobadas
    // (solo pendientes) y team_players no devuelve filas activas.
    const { client: c, calls } = client({
      liga_registration_players: none,
      player_private: { data: [{ player_id: "p1" }], error: null },
      team_players: none,
    })
    expect(await hasLiveRegistrationWithDni(c, "t1", "c1", ["12345678"])).toBe(false)
    expect(calls.some((x) => x[0] === "liga_registration_players" && x[2] === "liga_registrations.status" && x[3] !== "pending")).toBe(false)
  })

  it("un DNI que no pertenece a ningún jugador no consulta los planteles", async () => {
    const { client: c, calls } = client({ liga_registration_players: none, player_private: none })
    expect(await hasLiveRegistrationWithDni(c, "t1", "c1", ["12345678"])).toBe(false)
    expect(calls.some((x) => x[0] === "team_players")).toBe(false)
  })

  it('"error" si falla cualquiera de las consultas', async () => {
    expect(await hasLiveRegistrationWithDni(client({ liga_registration_players: failing }).client, "t", "c", ["12345678"])).toBe("error")
    expect(await hasLiveRegistrationWithDni(client({ player_private: failing }).client, "t", "c", ["12345678"])).toBe("error")
    expect(
      await hasLiveRegistrationWithDni(
        client({ player_private: { data: [{ player_id: "p1" }], error: null }, team_players: failing }).client,
        "t",
        "c",
        ["12345678"],
      ),
    ).toBe("error")
  })
})
