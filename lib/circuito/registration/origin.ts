// De dónde viene un envío, para el límite por origen (X3). La dirección IP es un
// dato personal: nunca se guarda, solo una huella con clave que no se puede
// revertir. Solo servidor (node:crypto).

import { createHmac } from "node:crypto"

/**
 * En Vercel, x-forwarded-for lo escribe la plataforma con la dirección de quien se
 * conecta y no se puede falsear. Sin dirección, todos comparten el mismo límite: es
 * preferible a quedar sin freno.
 */
export function clientAddress(headers: { get(name: string): string | null }): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0].trim()
  return forwarded || headers.get("x-real-ip")?.trim() || "desconocido"
}

export function originHash(address: string, key: string): string {
  return createHmac("sha256", key).update(`circuito-inscripcion:${address}`).digest("hex")
}
