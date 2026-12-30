import { ACTIVITIES, waLink } from "@/lib/site"

/** WhatsApp del Circuito: el de "Torneos y competencia", con su mismo mensaje. */
export function circuitoWhatsAppLink(): string {
  const { waNumber, waMessage } = ACTIVITIES.find((a) => a.id === "torneos")!
  return waLink(waMessage, waNumber)
}
