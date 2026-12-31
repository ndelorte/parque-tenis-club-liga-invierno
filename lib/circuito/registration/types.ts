import type { Database } from "@/lib/supabase/types"

type RegistrationCategoryRow = Database["public"]["Tables"]["circuito_registration_categories"]["Row"]

export type RegistrationStatus = RegistrationCategoryRow["status"]

/** Para unificar fichas: el resto del código entra por lib/data/circuito/registrations.ts. */
export const REGISTRATION_ENTRIES_TABLE = "circuito_registration_categories"
