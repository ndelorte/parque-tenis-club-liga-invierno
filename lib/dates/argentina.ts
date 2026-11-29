// Fecha y hora "de pared" en Argentina. El servidor (Vercel) corre en UTC:
// desde las 21 h de Buenos Aires ya es el día siguiente para `new Date()`.
// Todo lo que decide "qué año / mes / día es hoy" para el club tiene que pasar
// por acá y no por getFullYear()/getMonth()/getDate().
export const AR_TIME_ZONE = "America/Argentina/Buenos_Aires"

// "en-CA" da el formato ISO "YYYY-MM-DD".
const dateKeyFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: AR_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
})

/** Clave "YYYY-MM-DD" del día de `now` en Argentina. */
export function getArgentinaDateKey(now: Date = new Date()): string {
  return dateKeyFormat.format(now)
}

/** Año calendario en Argentina. */
export function getArgentinaYear(now: Date = new Date()): number {
  return Number(getArgentinaDateKey(now).slice(0, 4))
}

/** Mes calendario (1-12) en Argentina. */
export function getArgentinaMonth(now: Date = new Date()): number {
  return Number(getArgentinaDateKey(now).slice(5, 7))
}
