import { getArgentinaDateKey } from "@/lib/dates/argentina"
import { buildFixtureTables } from "./dataset"
import { createMemoryClient, type FixtureClient, type FixtureTables } from "./memoryClient"
import type { FixtureScenario } from "./mode"

// Los datos se arman una vez por escenario y día (las fechas son relativas a hoy).
let cached: { key: string; tables: FixtureTables } | null = null

export function createFixtureClient(scenario: FixtureScenario): FixtureClient {
  const key = `${scenario}:${getArgentinaDateKey()}`
  if (cached?.key !== key) cached = { key, tables: buildFixtureTables(scenario) }
  return createMemoryClient(cached.tables)
}
