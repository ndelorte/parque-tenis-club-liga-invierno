// Modelo del panel de los americanos (/panel-circuito/americanos): la lista del año, qué
// categorías se pueden cambiar y la carga de resultados. Las reglas de qué se puede guardar
// están en americanos.ts; acá, cómo se muestra.

import { dateParts } from "@/lib/dates/dateOnly"
import type { NamedPlayer } from "@/lib/players/similarNames"
import {
  americanoCategories,
  AMERICANO_STEPS,
  type AmericanoKind,
  type AmericanoResult,
  type AmericanoStep,
} from "./americanos"
import type { SeasonAmericano } from "./calendar2027"
import { categoryFullName } from "./tournamentLanding"

// ── Lista del año ─────────────────────────────────────────────

export const AMERICANO_KIND_NAMES: Record<AmericanoKind, string> = {
  single: "Single",
  doble: "Doble",
  mixto: "Mixto",
  aniversario: "Aniversario",
}
export const americanoTitle = (kind: AmericanoKind) =>
  kind === "aniversario" ? "Americano Aniversario" : `Americano de ${AMERICANO_KIND_NAMES[kind]}`

/** "Viernes 26 de marzo de 2027". */
export function americanoDateText(date: string): string {
  const { weekday, day, month, year } = dateParts(date)
  return `${weekday} ${day} de ${month} de ${year}`
}

export type AmericanoState = "not_created" | "upcoming" | "registration_open" | "finished"

export const AMERICANO_STATE_NAMES: Record<AmericanoState, string> = {
  not_created: "Sin crear",
  upcoming: "Próximo",
  registration_open: "Inscripción abierta",
  finished: "Finalizado",
}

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

// ── Categorías ────────────────────────────────────────────────

export interface AmericanoCategoryOption {
  slug: string
  name: string // "Single Caballeros Segunda"
  selected: boolean
  locked: string | null // por qué no se puede sacar
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/**
 * Las del Circuito de esa modalidad; de uno publicado, solo las suyas, porque no se le agregan.
 * `registrations`: inscripciones por categoría (id), también las rechazadas, que impiden sacarla igual;
 * null si no se pudieron leer: tampoco se saca ninguna de las ya elegidas.
 */
export function categoryOptions(
  americano: {
    kind: AmericanoKind
    date: string
    status: "upcoming" | "finished"
    categories: readonly { id: string; slug: string; results: readonly unknown[] }[]
  },
  registrations: ReadonlyMap<string, number> | null,
): AmericanoCategoryOption[] {
  return americanoCategories(americano.kind, Number(americano.date.slice(0, 4))).flatMap((category) => {
    const own = americano.categories.find((c) => c.slug === category.slug)
    if (!own && americano.status === "finished") return []
    const entries = own ? (registrations?.get(own.id) ?? 0) : 0
    const used = [
      ...(entries > 0 ? [count(entries, "inscripción", "inscripciones")] : []),
      ...(own && own.results.length > 0 ? ["resultados"] : []),
    ]
    const unread = own && !registrations ? "No se pudieron leer sus inscripciones: por ahora no se puede sacar." : null
    const locked = used.length > 0 ? `Tiene ${used.join(" y ")}: no se puede sacar.` : unread
    return [{ slug: category.slug, name: categoryFullName(category), selected: !!own, locked }]
  })
}

// ── Confirmados ───────────────────────────────────────────────

export interface AmericanoEntrant {
  id: string // único por categoría y jugadores
  categoryId: string
  players: NamedPlayer[] // uno, o dos en doble y mixto
}

/** Los mismos jugadores son el mismo renglón, en cualquier orden. */
export const playersKey = (playerIds: readonly string[]) => [...playerIds].sort().join("+")
export const entrantId = (categoryId: string, playerIds: readonly string[]) => `${categoryId}:${playersKey(playerIds)}`

/** Los confirmados de cada categoría, una sola vez aunque se hayan anotado dos. */
export function americanoEntrants(
  registrations: readonly {
    playerName: string
    entries: readonly { categoryId: string; partnerName: string | null; status: string; playerIds: readonly string[] }[]
  }[],
  players: readonly NamedPlayer[],
): AmericanoEntrant[] {
  const nameOf = new Map(players.map((p) => [p.id, p.displayName]))
  const entrants = new Map<string, AmericanoEntrant>()
  for (const { playerName, entries } of registrations) {
    for (const { categoryId, partnerName, status, playerIds } of entries) {
      if (status !== "confirmed" || playerIds.length === 0) continue
      const id = entrantId(categoryId, playerIds)
      if (entrants.has(id)) continue
      // Una ficha dada de baja no está en `players`: queda el nombre con el que se anotó.
      const written = [playerName, partnerName ?? "Compañero sin nombre"]
      const named = playerIds.map((playerId, i) => ({ id: playerId, displayName: nameOf.get(playerId) ?? written[i] }))
      entrants.set(id, { id, categoryId, players: named })
    }
  }
  return [...entrants.values()]
}

// ── Resultados ────────────────────────────────────────────────

export interface ResultRow {
  key: string // playersKey
  name: string // "Salas Martín" o "Salas Martín / Rivas Juan"
  players: NamedPlayer[]
  registered: boolean // confirmado en la inscripción
  step: AmericanoStep | null // null: no se guarda ni suma
}

export function resultRow(players: readonly NamedPlayer[], over: Partial<ResultRow> = {}): ResultRow {
  return {
    key: playersKey(players.map((p) => p.id)),
    name: players.map((p) => p.displayName).join(" / "),
    players: [...players],
    registered: false,
    step: null,
    ...over,
  }
}

/** Los confirmados (null: no se pudieron leer, y no se sabe quién se inscribió) y quienes ya tienen un resultado, por nombre. */
export function resultRows(
  entrants: readonly Pick<AmericanoEntrant, "players">[] | null,
  saved: readonly { step: AmericanoStep; players: readonly NamedPlayer[] }[],
): ResultRow[] {
  const rows = new Map((entrants ?? []).map(({ players }) => resultRow(players, { registered: true })).map((r) => [r.key, r]))
  for (const { step, players } of saved) {
    const row = resultRow(players, { step })
    rows.set(row.key, { ...row, registered: !entrants || rows.has(row.key) })
  }
  return [...rows.values()].sort((a, b) => a.name.localeCompare(b.name, "es"))
}

/** Lo que se cambió en una categoría y todavía no se guardó. */
export interface ResultsDraft {
  steps: Readonly<Record<string, AmericanoStep | null>> // por key
  added: readonly ResultRow[] // no se inscribieron
  removed: readonly string[] // agregados que se quitaron de la lista
}
export const EMPTY_DRAFT: ResultsDraft = { steps: {}, added: [], removed: [] }

/** La lista como se ve: lo guardado con los cambios encima. Los agregados van al final. */
export function withDraft(rows: readonly ResultRow[], { steps, added, removed }: ResultsDraft): ResultRow[] {
  const known = new Set(rows.map((r) => r.key))
  return [...rows, ...added.filter((r) => !known.has(r.key))]
    .filter((r) => r.registered || !removed.includes(r.key))
    .map((r) => ({ ...r, step: r.key in steps ? steps[r.key] : r.step }))
}

/** Al sacar un renglón de la lista, en cuál sigue el foco: el siguiente o, si era el último, el anterior. */
export function focusAfterRemoving(rows: readonly ResultRow[], key: string): string | null {
  const i = rows.findIndex((r) => r.key === key)
  return (rows[i + 1] ?? rows[i - 1])?.key ?? null
}

/** Lo que se guarda: los que tienen escalón. */
export const toResults = (rows: readonly ResultRow[]): AmericanoResult[] =>
  rows.flatMap(({ step, players }) => (step ? [{ step, playerIds: players.map((p) => p.id) }] : []))

export function hasUnsavedResults(saved: readonly ResultRow[], shown: readonly ResultRow[]): boolean {
  const steps = (rows: readonly ResultRow[]) =>
    rows.filter((r) => r.step).map((r) => `${r.key}=${r.step}`).sort().join()
  return steps(saved) !== steps(shown)
}

/** Aviso, no impide guardar ni publicar: lo normal es un campeón. */
export function championWarning(rows: readonly ResultRow[]): string | null {
  const champions = rows.filter((r) => r.step === "champion").length
  if (champions === 1 || rows.every((r) => !r.step)) return null
  return champions === 0 ? "No hay ningún campeón." : `Hay ${champions} campeones.`
}

/** Lo que conviene mirar antes de publicar, por categoría. Ninguno lo impide. */
export function publishWarnings(categories: readonly { name: string; rows: readonly ResultRow[] }[]): string[] {
  return categories.flatMap(({ name, rows }) => {
    if (rows.every((r) => !r.step)) return [`${name}: sin resultados, no suma nadie.`]
    const warning = championWarning(rows)
    return warning ? [`${name}: ${warning[0].toLowerCase()}${warning.slice(1)}`] : []
  })
}

/** Los que figuran en más de un renglón con escalón: no se puede guardar. */
export function repeatedPlayers(rows: readonly ResultRow[]): string[] {
  const seen = new Set<string>()
  const repeated = new Set<string>()
  for (const { id, displayName } of rows.filter((r) => r.step).flatMap((r) => r.players)) {
    if (seen.has(id)) repeated.add(displayName)
    seen.add(id)
  }
  return [...repeated]
}

/** "Campeón: 250 puntos" */
export const STEP_OPTIONS = AMERICANO_STEPS.map(({ id, name, points }) => ({ id, label: `${name}: ${points} puntos` }))
