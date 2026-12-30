import { expect, it } from "vitest"
import { circuitoWhatsAppLink } from "../whatsapp"

it("el link va al WhatsApp del Circuito (11 3435-9489) y no al general del club", () => {
  expect(circuitoWhatsAppLink()).toMatch(/^https:\/\/wa\.me\/5491134359489\?text=/)
})
