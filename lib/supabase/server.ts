import { createServerClient } from "@supabase/ssr"
import { cookies } from "next/headers"
import { assertRealDatabaseAllowed } from "@/lib/fixtures/mode"
import type { Database } from "./types"

export async function createClient() {
  assertRealDatabaseAllowed()
  const cookieStore = await cookies()

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            )
          } catch {
            // Server component — cookies de solo lectura, se ignoran los setAll
          }
        },
      },
    },
  )
}
