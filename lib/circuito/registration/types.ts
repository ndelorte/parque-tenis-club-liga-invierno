import type { Database } from "@/lib/supabase/types"

type RegistrationCategoryRow = Database["public"]["Tables"]["circuito_registration_categories"]["Row"]

export type RegistrationStatus = RegistrationCategoryRow["status"]
