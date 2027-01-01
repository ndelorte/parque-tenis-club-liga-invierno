import { afterEach, describe, expect, it, vi } from "vitest"
import { PROFILES_PUBLISHED, profilesEnabled } from "../enabled"

afterEach(() => vi.unstubAllEnvs())

const environment = (env: Record<string, string | undefined>) => {
  for (const key of ["NODE_ENV", "VERCEL", "VERCEL_ENV", "CIRCUITO_FIXTURES"]) vi.stubEnv(key, env[key] ?? "")
}

// Valen con los perfiles apagados y prendidos: prenderlos no obliga a tocar los tests.
describe("interruptor de los perfiles (J8)", () => {
  it("en la web manda solo la constante, aunque pidan los datos de ejemplo", () => {
    for (const env of [
      {},
      { NODE_ENV: "production", CIRCUITO_FIXTURES: "perfiles" },
      { NODE_ENV: "development", VERCEL: "1", CIRCUITO_FIXTURES: "perfiles" },
      { NODE_ENV: "development", VERCEL_ENV: "preview", CIRCUITO_FIXTURES: "perfiles" },
      { NODE_ENV: "development", CIRCUITO_FIXTURES: "en-juego" },
    ]) {
      environment(env)
      expect(profilesEnabled()).toBe(PROFILES_PUBLISHED)
    }
  })

  it("con los datos de ejemplo de los perfiles, en una máquina propia, se ven prendidos", () => {
    environment({ NODE_ENV: "development", CIRCUITO_FIXTURES: "perfiles" })
    expect(profilesEnabled()).toBe(true)
  })
})
