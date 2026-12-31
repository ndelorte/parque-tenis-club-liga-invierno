import Link from "next/link"
import type { RegistrationStrip } from "@/lib/circuito/openRegistrations"

// Inscripción abierta de un torneo o un americano que no es el que se está viendo.
export function InscripcionFranja({ registration }: { registration: RegistrationStrip | null }) {
  if (!registration) return null
  return (
    <aside className="cdp-inscripcion" aria-label="Inscripción abierta">
      <p>
        <span>Inscripción abierta:</span> <span>{registration.name}</span>
      </p>
      <p>{registration.detail}</p>
      <Link href={registration.href} className="cdp-boton">
        Inscribirme
      </Link>
    </aside>
  )
}
