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

interface CreatedAmericano {
  id: string
  date: string
  kind: AmericanoKind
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

/** Las fechas del calendario y los que se crearon a mano, por fecha. */
export function americanoList(calendar: readonly SeasonAmericano[], created: readonly CreatedAmericano[]): AmericanoListRow[] {
  const missing = calendar.filter((c) => !created.some((a) => a.date === c.date && a.kind === c.kind))
  return [
    ...created.map((a): AmericanoListRow => ({ id: a.id, date: a.date, kind: a.kind, state: americanoState(a) })),
    ...missing.map(({ date, kind }): AmericanoListRow => ({ id: null, date, kind, state: "not_created" })),
  ].sort((a, b) => a.date.localeCompare(b.date) || a.kind.localeCompare(b.kind))
}
