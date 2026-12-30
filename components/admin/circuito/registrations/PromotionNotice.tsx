import { AlertTriangle } from "lucide-react"
import { TITLES_FOR_PROMOTION } from "@/lib/circuito/registration/promotion"

// Marca de una inscripción que el admin tiene que mirar. Nunca bloquea.
export function Mark({ children }: { children: React.ReactNode }) {
  return (
    <span className="flex items-start gap-1.5 text-sm font-semibold text-pending">
      <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span className="min-w-0">{children}</span>
    </span>
  )
}

/** Aviso de ascenso (I11): ya ganó 2 torneos mensuales del año en la categoría. */
export function PromotionNotice({ names }: { names: string[] }) {
  if (names.length === 0) return null
  return (
    <Mark>
      Aviso de ascenso: {names.join(" y ")} ya {names.length > 1 ? "tienen" : "tiene"} {TITLES_FOR_PROMOTION} títulos o más
      este año en esta categoría.
    </Mark>
  )
}
