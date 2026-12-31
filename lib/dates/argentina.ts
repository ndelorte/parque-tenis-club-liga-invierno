// Fecha y hora "de pared" en Argentina. El servidor (Vercel) corre en UTC:
// desde las 21 h de Buenos Aires ya es el día siguiente para `new Date()`.
// Todo lo que decide "qué año / mes / día es hoy" para el club tiene que pasar
// por acá y no por getFullYear()/getMonth()/getDate().
export const AR_TIME_ZONE = "America/Argentina/Buenos_Aires"

// Se arma con formatToParts y no con el texto formateado: así no depende de que
// el locale ("en-CA") dé el formato ISO en cada versión de Node/ICU.
const dateParts = new Intl.DateTimeFormat("en-US", {
  timeZone: AR_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
})

function argentinaParts(now: Date): { year: string; month: string; day: string } {
  const parts = dateParts.formatToParts(now)
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? ""
  return { year: get("year").padStart(4, "0"), month: get("month").padStart(2, "0"), day: get("day").padStart(2, "0") }
}

/** Clave "YYYY-MM-DD" del día de `now` en Argentina. */
export function getArgentinaDateKey(now: Date = new Date()): string {
  const { year, month, day } = argentinaParts(now)
  return `${year}-${month}-${day}`
}

export interface CalendarDay {
  year: number
  month: number // 1-12
  day: number
}

/** El día de `now` en Argentina, en números. */
export function getArgentinaDay(now: Date = new Date()): CalendarDay {
  const { year, month, day } = argentinaParts(now)
  return { year: Number(year), month: Number(month), day: Number(day) }
}

/** Clave "YYYY-MM-DD" de un día. */
export function dateKeyOf({ year, month, day }: CalendarDay): string {
  return [String(year).padStart(4, "0"), String(month).padStart(2, "0"), String(day).padStart(2, "0")].join("-")
}

/** Año calendario en Argentina. */
export function getArgentinaYear(now: Date = new Date()): number {
  return Number(argentinaParts(now).year)
}

/** Mes calendario (1-12) en Argentina. */
export function getArgentinaMonth(now: Date = new Date()): number {
  return Number(argentinaParts(now).month)
}
