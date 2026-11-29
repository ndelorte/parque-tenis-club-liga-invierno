// Año del Final Master que usan el panel y la web pública.
//
// Override solo para pruebas e2e (Cypress): FINAL_MASTER_YEAR=2099 permite
// trabajar con una edición de prueba sin tocar la real. Es server-only (sin
// NEXT_PUBLIC_) y NO hay que setearla en Vercel.
import { getArgentinaYear } from "@/lib/dates/argentina"

// Se re-exporta para no romper a quien ya lo importa desde acá.
export { getArgentinaYear }

export function getFinalMasterYearOverride(): number | null {
  const raw = process.env.FINAL_MASTER_YEAR
  const n = Number(raw)
  return raw && Number.isInteger(n) && n >= 2000 && n <= 2100 ? n : null
}

// Año para crear un Final Master nuevo: el override o el año actual en AR.
export function getFinalMasterYear(now: Date = new Date()): number {
  return getFinalMasterYearOverride() ?? getArgentinaYear(now)
}
