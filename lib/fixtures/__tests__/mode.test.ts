import { afterEach, describe, expect, it, vi } from "vitest"

const supabaseJs = vi.hoisted(() => ({ createClient: vi.fn(() => ({ real: true })) }))
const supabaseSsr = vi.hoisted(() => ({ createServerClient: vi.fn(() => ({ real: true })) }))
vi.mock("@supabase/supabase-js", () => supabaseJs)
vi.mock("@supabase/ssr", () => supabaseSsr)
vi.mock("next/headers", () => ({ cookies: async () => ({ getAll: () => [], set: () => {} }) }))

import { createAdminClient } from "@/lib/supabase/admin"
import { createPublicClient } from "@/lib/supabase/public"
import { createClient as createServerSideClient } from "@/lib/supabase/server"
import { FIXTURE_SCENARIOS, getFixtureScenario } from "../mode"

function env(values: Record<string, string>) {
  for (const key of ["VERCEL", "VERCEL_ENV", "NODE_ENV", "CIRCUITO_FIXTURES"]) vi.stubEnv(key, values[key] ?? "")
}

afterEach(() => {
  vi.unstubAllEnvs()
  vi.clearAllMocks()
})

const LOCAL = { NODE_ENV: "development", CIRCUITO_FIXTURES: "en-juego" }

const OFF: [string, Record<string, string>][] = [
  ["sin la variable", { NODE_ENV: "development" }],
  ["build o servidor de producción", { ...LOCAL, NODE_ENV: "production" }],
  ["tests", { ...LOCAL, NODE_ENV: "test" }],
  ["producción de Vercel", { ...LOCAL, NODE_ENV: "production", VERCEL: "1", VERCEL_ENV: "production" }],
  ["vista previa de Vercel", { ...LOCAL, NODE_ENV: "production", VERCEL: "1", VERCEL_ENV: "preview" }],
  // Aunque algo de Vercel corriera con NODE_ENV=development.
  ["VERCEL_ENV=production en desarrollo", { ...LOCAL, VERCEL_ENV: "production" }],
  ["VERCEL_ENV=preview en desarrollo", { ...LOCAL, VERCEL_ENV: "preview" }],
  ["VERCEL_ENV=development", { ...LOCAL, VERCEL_ENV: "development" }],
  ["VERCEL sin VERCEL_ENV", { ...LOCAL, VERCEL: "1" }],
]

describe("modo de datos de ejemplo", () => {
  it.each(OFF)("apagado: %s, y se usa la base real", (_, values) => {
    env(values)
    expect(getFixtureScenario()).toBeNull()
    expect(createPublicClient()).toEqual({ real: true })
    expect(createAdminClient()).toEqual({ real: true })
    expect(supabaseJs.createClient).toHaveBeenCalledTimes(2)
  })

  it("apagado, un valor desconocido no molesta", () => {
    env({ NODE_ENV: "production", CIRCUITO_FIXTURES: "cualquiera" })
    expect(getFixtureScenario()).toBeNull()
  })

  it.each(Object.keys(FIXTURE_SCENARIOS))("en desarrollo local se activa con el escenario %s", (scenario) => {
    env({ ...LOCAL, CIRCUITO_FIXTURES: scenario })
    expect(getFixtureScenario()).toBe(scenario)
  })

  it.each(["1", "En-Juego", "toString"])("en desarrollo local, el valor desconocido «%s» lanza", (value) => {
    env({ ...LOCAL, CIRCUITO_FIXTURES: value })
    expect(() => createPublicClient()).toThrow(/Escenarios: en-juego/)
    expect(supabaseJs.createClient).not.toHaveBeenCalled()
  })
})

describe("con el modo activo", () => {
  it("la lectura pública no se conecta a Supabase ni necesita sus variables", async () => {
    env(LOCAL)
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "")
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "")
    const { data } = await createPublicClient().from("circuito_editions").select("*")
    expect(data?.length).toBeGreaterThan(0)
    expect(supabaseJs.createClient).not.toHaveBeenCalled()
  })

  it("el panel no puede abrir ninguna conexión a la base real", async () => {
    env(LOCAL)
    expect(() => createAdminClient()).toThrow(/está bloqueada/)
    await expect(createServerSideClient()).rejects.toThrow(/está bloqueada/)
    expect(supabaseJs.createClient).not.toHaveBeenCalled()
    expect(supabaseSsr.createServerClient).not.toHaveBeenCalled()
  })
})
