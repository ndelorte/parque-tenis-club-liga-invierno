import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js"
import { createFixtureClient } from "@/lib/fixtures/client"
import { getFixtureScenario } from "@/lib/fixtures/mode"
import type { Database } from "./types"

// Cliente anónimo SIN cookies, para lecturas de datos públicos (RLS
// `public_select_*`). Al no tocar `cookies()`, las páginas que lo usan pueden
// prerenderizarse y cachearse (ISR). Para escrituras o datos del panel usar
// `createClient` (server.ts) o `createAdminClient`.
//
// En desarrollo local con CIRCUITO_FIXTURES devuelve datos de ejemplo en
// memoria en vez de conectarse (lib/fixtures/mode.ts). Se reemplaza la fuente
// entera: nunca se mezclan ejemplos con datos reales.
export function createPublicClient(): SupabaseClient<Database> {
  const scenario = getFixtureScenario()
  if (scenario) return createFixtureClient(scenario) as unknown as SupabaseClient<Database>

  return createSupabaseClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  )
}
