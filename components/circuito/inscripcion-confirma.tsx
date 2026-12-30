import { circuitoWhatsAppLink } from "@/lib/circuito/whatsapp"

// Lo que pasa después de enviar (I2), con el WhatsApp del Circuito.
export function ClubConfirma({ strong = false }: { strong?: boolean }) {
  const confirm = "El club la tiene que confirmar."
  return (
    <>
      {strong ? <b>{confirm}</b> : confirm} Si tenés dudas,{" "}
      <a className="cdp-i-escribinos" href={circuitoWhatsAppLink()} target="_blank" rel="noopener noreferrer">
        escribinos
      </a>
      .
    </>
  )
}
