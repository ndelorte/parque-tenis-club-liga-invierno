// Fechas sin hora ("AAAA-MM-DD", el tipo `date` de Postgres), sin pasar por la zona
// horaria del servidor: `new Date("2027-01-29")` puede caer en el día anterior.

const WEEKDAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"]
const MONTHS = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
]

export interface DateParts {
  day: number
  month: string // "enero"
  weekday: string // "Viernes"
  year: number
}

export function dateParts(date: string): DateParts {
  const [year, month, day] = date.slice(0, 10).split("-").map(Number)
  return { day, month: MONTHS[month - 1], weekday: WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()], year }
}

/** ¿Es una fecha real con esa forma? "2027-02-30" no lo es. */
export function isDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
}
