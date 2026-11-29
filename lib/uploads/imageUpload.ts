// Subida de imágenes del panel (fotos de premiación y logos de sponsors) por
// server action. Lógica pura, sin UI ni servidor.
//
// El body de un server action tiene tope (`serverActions.bodySizeLimit` en
// next.config.ts: 4 MB, porque Vercel corta una función en 4,5 MB). Un pedido
// que lo pasa se corta antes de llegar al código y el panel muestra la página
// de error. Por eso el máximo por imagen es menor que ese tope (deja margen
// para el overhead del multipart: boundary, nombres de campo, epígrafe) y el
// panel manda UNA imagen por pedido.
export const SERVER_ACTION_BODY_LIMIT_BYTES = 4 * 1024 * 1024 // = bodySizeLimit "4mb"
export const MAX_IMAGE_BYTES = Math.floor(3.5 * 1024 * 1024)
export const MAX_IMAGE_LABEL = "3,5 MB"

export const ALLOWED_IMAGE_TYPES: readonly string[] = ["image/png", "image/jpeg", "image/webp"]

export interface ImageFileInfo {
  name: string
  size: number
  type: string
}

/** Motivo por el que una imagen no se puede subir, o null si pasa el chequeo previo. */
export function imageFileProblem(file: ImageFileInfo): string | null {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) return "Usá una imagen PNG, JPG o WebP"
  if (file.size === 0) return "El archivo está vacío"
  if (file.size > MAX_IMAGE_BYTES) {
    return `pesa ${formatMegabytes(file.size)} y el máximo es ${MAX_IMAGE_LABEL}. Achicala o exportala con menos calidad`
  }
  return null
}

/** Separa las imágenes que se pueden mandar de las que se rechazan antes de enviar. */
export function splitUploadableImages<T extends ImageFileInfo>(files: T[]): {
  accepted: T[]
  rejected: { name: string; reason: string }[]
} {
  const accepted: T[] = []
  const rejected: { name: string; reason: string }[] = []
  for (const file of files) {
    const problem = imageFileProblem(file)
    if (problem) rejected.push({ name: file.name, reason: problem })
    else accepted.push(file)
  }
  return { accepted, rejected }
}

export function formatMegabytes(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`
}

export function uploadProgressLabel(current: number, total: number): string {
  return `Subiendo ${current} de ${total}`
}

export interface UploadOutcome {
  name: string
  error?: string
}

/**
 * Resumen final de un lote subido de a una: null si todas subieron; si no,
 * cuántas subieron y cuáles fallaron y por qué.
 */
export function summarizeUploads(outcomes: UploadOutcome[]): string | null {
  const failed = outcomes.filter((o) => o.error)
  if (failed.length === 0) return null
  const done = outcomes.length - failed.length
  const head = done > 0 ? `Se subieron ${done} de ${outcomes.length}.` : "No se subió ninguna foto."
  const detail = failed.map((o) => `${o.name}: ${o.error}`).join(" · ")
  return `${head} No se pudieron subir: ${detail}`
}

/** Mensaje para un pedido que falló sin respuesta del servidor (red, tamaño, error inesperado). */
export function requestFailureMessage(): string {
  return `No se pudo enviar la imagen. Revisá la conexión y que pese menos de ${MAX_IMAGE_LABEL}, y probá de nuevo`
}
