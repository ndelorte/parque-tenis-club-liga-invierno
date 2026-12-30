import type { RegistrationStrip } from "@/lib/circuito/tournamentLanding"

// Inscripción abierta al próximo torneo mientras se juega este. Todavía sin
// botón: la inscripción online no existe y no hay destino decidido (OQ-77).
export function InscripcionFranja({ registration }: { registration: RegistrationStrip | null }) {
  if (!registration) return null
  return (
    <aside className="cdp-inscripcion" aria-label="Inscripción al próximo torneo">
      <p>
        <span>Inscripción abierta:</span> <span>{registration.name}</span>
      </p>
      <p>{registration.detail}</p>
    </aside>
  )
}
