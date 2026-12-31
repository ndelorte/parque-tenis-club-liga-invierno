// Los americanos de la temporada: el calendario unido con los que se crearon en la base.
// Lo usan el panel y la sección pública.

import type { AmericanoKind } from "./americanos"
import type { SeasonAmericano } from "./calendar2027"

export const AMERICANO_KIND_NAMES: Record<AmericanoKind, string> = {
  single: "Single",
  doble: "Doble",
  mixto: "Mixto",
  aniversario: "Aniversario",
}

export type AmericanoState = "not_created" | "upcoming" | "registration_open" | "finished"

/** Un americano creado, con su lugar en el calendario. */
interface Placed extends SeasonAmericano {
  // Su fecha original en el calendario, que no cambia al moverlo. null: no es del calendario.
  // undefined: falta la migración 037.
  calendar_date?: string | null
}

interface CreatedAmericano extends Placed {
  id: string
  status: "upcoming" | "finished"
  registration_open: boolean
}

export function americanoState({ status, registration_open }: Pick<CreatedAmericano, "status" | "registration_open">): AmericanoState {
  if (status === "finished") return "finished"
  return registration_open ? "registration_open" : "upcoming"
}

export interface AmericanoListRow extends SeasonAmericano {
  id: string | null // null: es del calendario y todavía no se creó
  state: AmericanoState
}

/**
 * Las fechas del calendario y los que se crearon a mano, por fecha. Uno que se movió ocupa su
 * lugar del calendario con la fecha nueva: la original no se muestra y el total no cambia.
 */
export function americanoList(calendar: readonly SeasonAmericano[], created: readonly CreatedAmericano[]): AmericanoListRow[] {
  const missing = calendar.filter((c) => !created.some((a) => a.kind === c.kind && (a.calendar_date === c.date || a.date === c.date)))
  return [
    ...created.map((a): AmericanoListRow => ({ id: a.id, date: a.date, kind: a.kind, state: americanoState(a) })),
    ...missing.map(({ date, kind }): AmericanoListRow => ({ id: null, date, kind, state: "not_created" })),
  ].sort((a, b) => a.date.localeCompare(b.date) || a.kind.localeCompare(b.kind))
}

/**
 * Con qué fecha original queda un americano al pasarlo a `date`: conserva la suya. Uno que no es
 * del calendario toma la de `date`, si está libre, igual que al crearlo a mano ahí. A la fecha de
 * otro del calendario que todavía no se creó no se puede mover: serían dos el mismo día.
 */
export function moveAmericano(
  calendar: readonly SeasonAmericano[],
  americano: Placed,
  others: readonly Placed[],
  date: string,
): { ok: true; calendarDate: string | null } | { ok: false; error: string } {
  const { kind } = americano
  const isFree = (day: string) =>
    calendar.some((c) => c.kind === kind && c.date === day) &&
    !others.some((o) => o.kind === kind && (o.calendar_date ?? o.date) === day)
  const own = americano.calendar_date ?? (isFree(americano.date) ? americano.date : null)
  if (own === null) return { ok: true, calendarDate: isFree(date) ? date : null }
  if (date !== own && isFree(date))
    return {
      ok: false,
      error: "En el calendario ya hay otro de esa modalidad ese día, todavía sin crear. Elegí otra fecha, o crealo primero y pasalo a otro día.",
    }
  return { ok: true, calendarDate: own }
}
