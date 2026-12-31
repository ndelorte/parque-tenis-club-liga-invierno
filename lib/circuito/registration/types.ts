import type { Database } from "@/lib/supabase/types"

type RegistrationCategoryRow = Database["public"]["Tables"]["circuito_registration_categories"]["Row"]

export type RegistrationStatus = RegistrationCategoryRow["status"]

/** A qué se inscribe: un torneo mensual o un americano, por el final de su dirección. */
export interface RegistrationTarget {
  type: "monthly" | "americano"
  slug: string
}

/** Para unificar fichas: el resto del código entra por lib/data/circuito/registrations.ts. */
export const REGISTRATION_ENTRIES_TABLE = "circuito_registration_categories"
