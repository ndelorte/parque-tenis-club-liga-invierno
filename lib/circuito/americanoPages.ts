// La sección pública de los americanos: la página con las fechas del año y la de cada uno
// (A1 y A2). Presentación: qué se puede ver en cada estado, sin reglas deportivas nuevas.
// Los inscriptos no se publican, ni cuántos son (I6). El que no abrió la inscripción muestra
// solo la fecha y la modalidad.

import { dateParts, isDateOnly } from "@/lib/dates/dateOnly"
import type { NameLinks } from "@/lib/players/profiles/links"
import {
  americanoCategories,
  AMERICANO_STEPS,
  awardsPoints,
  type AmericanoKind,
  type AmericanoStep,
} from "./americanos"
import { AMERICANO_KIND_NAMES, americanoList, type AmericanoListRow } from "./americanoSeason"
import { AMERICANOS_CALENDAR_2027, type SeasonAmericano } from "./calendar2027"
import type { RankedCategory } from "./fixedCategories"
import { AMERICANOS_PATH } from "./navigation"
import { groupCategories } from "./registration/form"
import { acceptsRegistration, registrationClosesText } from "./registrationOpen"
import { RULES_2027_FROM_YEAR } from "./season"
import { joinList, plural } from "./tournamentLanding"

/** Un americano como lo puede leer el sitio. */
export interface PublicAmericano extends SeasonAmericano {
  id: string
  status: "upcoming" | "finished"
  registration_open: boolean
  registration_closes_on: string | null
  winner_team: string | null // solo del Aniversario ya publicado
  calendar_date?: string | null // su fecha original en el calendario (americanoSeason.ts)
  categories: { id: string; slug: string }[]
}

// ── Nombre, fecha y dirección ────────────────────────────────────────────────

const NAMES: Record<AmericanoKind, string> = {
  single: "Americano de single",
  doble: "Americano de dobles",
  mixto: "Americano mixto",
  aniversario: "Americano Aniversario",
}
export const americanoName = (kind: AmericanoKind) => NAMES[kind]

/** "24 de marzo". */
export function americanoShortDay(date: string): string {
  const { day, month } = dateParts(date)
  return `${day} de ${month}`
}
/** "Miércoles 24 de marzo". */
export const americanoDay = (date: string) => `${dateParts(date).weekday} ${americanoShortDay(date)}`

/** "doble-24-marzo-2027": fecha y modalidad, que juntas no se repiten. */
export function americanoSlug({ date, kind }: SeasonAmericano): string {
  const { day, month, year } = dateParts(date)
  return `${kind}-${day}-${month}-${year}`
}
export const americanoHref = (americano: SeasonAmericano) => `${AMERICANOS_PATH}/${americanoSlug(americano)}`

/** Lo inverso de americanoSlug, o null. El Aniversario no tiene página: tampoco dirección. */
export function parseAmericanoSlug(slug: string): SeasonAmericano | null {
  const [, kind, day, month, year] = /^(single|doble|mixto)-(\d{1,2})-([a-z]+)-(\d{4})$/.exec(slug) ?? []
  if (!kind) return null
  for (let m = 1; m <= 12; m++) {
    const date = `${year}-${String(m).padStart(2, "0")}-${day.padStart(2, "0")}`
    const americano = { date, kind: kind as AmericanoKind }
    // "31-febrero" no es una fecha: la base la rechazaría.
    if (dateParts(date).month === month) return isDateOnly(date) && americanoSlug(americano) === slug ? americano : null
  }
  return null
}

/** ¿Es una fecha del calendario, aunque no se haya creado o se haya pasado a otro día? */
export const isPlannedAmericano = ({ date, kind }: SeasonAmericano) =>
  AMERICANOS_CALENDAR_2027.some((a) => a.date === date && a.kind === kind)

/** Con página propia: los que tienen la inscripción abierta y los publicados. */
export const hasOwnPage = (americano: Pick<PublicAmericano, "kind" | "status" | "registration_open">) =>
  awardsPoints(americano.kind) && (americano.status === "finished" || acceptsRegistration(americano))

// ── Categorías ───────────────────────────────────────────────────────────────

type WithCategories = Pick<PublicAmericano, "date" | "kind" | "categories">

/** Las suyas, con su nombre, en el orden del Circuito. Con su propio id, no el de un torneo. */
export function americanoCategoryRows({ date, kind, categories }: WithCategories): (RankedCategory & { id: string })[] {
  return americanoCategories(kind, dateParts(date).year).flatMap(({ name, slug, type }) => {
    const own = categories.find((c) => c.slug === slug)
    return own ? [{ id: own.id, name, slug, type }] : []
  })
}

/** Agrupadas: "Doble Caballeros", con Intermedia y Segunda. */
const categoryGroups = (americano: WithCategories) => groupCategories(americanoCategoryRows(americano), dateParts(americano.date).year)

/** "Doble caballeros", "Single caballeros y damas", "Doble mixto". Sin categorías, "Doble". */
export function modalityText(americano: WithCategories): string {
  if (americano.kind === "mixto") return "Doble mixto"
  const name = AMERICANO_KIND_NAMES[americano.kind]
  const who = categoryGroups(americano).map(({ title }) => title.slice(name.length + 1).toLowerCase())
  return who.length > 0 ? `${name} ${joinList(who)}` : name
}

const isPair = (kind: AmericanoKind) => kind === "doble" || kind === "mixto"

/** "Doble caballeros, en pareja". */
export const modalityWithPair = (americano: WithCategories) =>
  modalityText(americano) + (isPair(americano.kind) ? ", en pareja" : "")

// ── Página de la temporada ───────────────────────────────────────────────────

export interface OpenAmericanoRow {
  id: string
  weekday: string // "Viernes"
  day: string // "2 de abril"
  name: string
  detail: string
  href: string
}

export interface AmericanoDateRow {
  key: string
  date: string
  day: string // "24 mar"
  name: string // "Doble"
  state: "finished" | "registration_open" | "upcoming" | "anniversary"
  href: string | null
  winner: string | null // equipo ganador del Aniversario
}

const byDate = (a: SeasonAmericano, b: SeasonAmericano) => a.date.localeCompare(b.date) || a.kind.localeCompare(b.kind)

function dateRow(row: AmericanoListRow, created: readonly PublicAmericano[]): AmericanoDateRow {
  const own = created.find((a) => a.id === row.id)
  const { day, month } = dateParts(row.date)
  const base = { key: americanoSlug(row), date: row.date, day: `${day} ${month.slice(0, 3)}`, name: AMERICANO_KIND_NAMES[row.kind] }
  if (!awardsPoints(row.kind)) return { ...base, state: "anniversary", href: null, winner: own?.winner_team ?? null }
  const state = row.state === "not_created" ? "upcoming" : row.state
  return { ...base, state, href: own && hasOwnPage(own) ? americanoHref(own) : null, winner: null }
}

/**
 * Las fechas de la temporada, aunque no se haya creado ninguna, y arriba los que tienen la
 * inscripción abierta. La temporada es la del año en curso si tiene fechas; si no, la última
 * que las tenga (provisorio, OQ-89: el calendario cargado es el de 2027).
 */
export function buildAmericanosPage(
  created: readonly PublicAmericano[],
  currentYear: number,
): { year: number; open: OpenAmericanoRow[]; dates: AmericanoDateRow[] } {
  const all = americanoList(AMERICANOS_CALENDAR_2027, created)
  const years = [...new Set(all.map((a) => dateParts(a.date).year))].filter((y) => y >= RULES_2027_FROM_YEAR)
  const year = years.includes(currentYear) ? currentYear : Math.max(RULES_2027_FROM_YEAR, ...years.filter((y) => y < currentYear))
  return {
    year,
    open: created
      .filter((a) => awardsPoints(a.kind) && acceptsRegistration(a))
      .sort(byDate)
      .map((a) => {
        const closes = registrationClosesText(a)
        return {
          id: a.id,
          weekday: dateParts(a.date).weekday,
          day: americanoShortDay(a.date),
          name: americanoName(a.kind),
          detail: `Inscripción abierta. ${modalityWithPair(a)}.${closes ? ` ${closes}.` : ""}`,
          href: americanoHref(a),
        }
      }),
    dates: all.filter((a) => dateParts(a.date).year === year).map((row) => dateRow(row, created)),
  }
}

// ── Página de un americano ───────────────────────────────────────────────────

/** Un jugador o una pareja con su escalón, como sale de la base. */
export interface PublicAmericanoResult {
  categoryId: string
  step: AmericanoStep
  players: string[]
  links?: NameLinks // uno por jugador
}

export interface AmericanoStepRow {
  step: AmericanoStep
  label: string
  points: number
  entrants: string[][] // cada uno, sus jugadores
  links?: NameLinks[] // los de cada uno
}

export interface AmericanoCategoryResults {
  id: string
  group: string // "Doble Caballeros"
  level: string // "Intermedia"
  steps: AmericanoStepRow[]
  championPoints: string // "puntos a cada uno"
}

interface AmericanoPageBase {
  name: string
  facts: string[]
}
export type AmericanoPage =
  | (AmericanoPageBase & { state: "open"; notice: string; groups: { title: string; levels: { id: string; label: string }[] }[] })
  | (AmericanoPageBase & { state: "finished"; categories: AmericanoCategoryResults[] })

// "Campeón", "Campeona", "Campeones" o "Campeonas". Semifinal, Cuartos y Octavos no cambian.
function stepLabel(step: AmericanoStep, people: number, women: boolean): string {
  const many = people > 1
  switch (step) {
    case "champion":
      return women ? (many ? "Campeonas" : "Campeona") : many ? "Campeones" : "Campeón"
    case "runner_up":
      return women ? (many ? "Subcampeonas" : "Subcampeona") : many ? "Subcampeones" : "Subcampeón"
    case "participant":
      return many ? "Participaron" : "Participó"
    default:
      return AMERICANO_STEPS.find((s) => s.id === step)!.name
  }
}

function categoryResults(
  { id, label, group }: { id: string; label: string; group: string },
  results: readonly PublicAmericanoResult[],
): AmericanoCategoryResults[] {
  const own = results.filter((r) => r.categoryId === id)
  // Una categoría sin resultados no figura, y no se explica por qué (A2).
  if (own.length === 0) return []
  const women = /damas/i.test(group)
  const champions = own.filter((r) => r.step === "champion").flatMap((r) => r.players)
  return [
    {
      id,
      group,
      level: label,
      championPoints: champions.length > 1 ? `puntos a cada ${women ? "una" : "uno"}` : "puntos",
      steps: AMERICANO_STEPS.flatMap(({ id: step, points }) => {
        const reached = own
          .filter((r) => r.step === step)
          .sort((a, b) => a.players.join(" ").localeCompare(b.players.join(" "), "es"))
        const entrants = reached.map((r) => r.players)
        const links = reached.map((r) => r.links)
        return entrants.length > 0 ? [{ step, points, entrants, links, label: stepLabel(step, entrants.flat().length, women) }] : []
      }),
    },
  ]
}

/**
 * Lo que muestra su página, o null si todavía no tiene: no abrió la inscripción, o la cerró y
 * los resultados no se publicaron. `results`: solo de uno publicado; en otro se ignoran.
 */
export function buildAmericanoPage(
  americano: PublicAmericano,
  results: readonly PublicAmericanoResult[],
): AmericanoPage | null {
  if (!hasOwnPage(americano)) return null
  const { kind, date, status } = americano
  const name = americanoName(kind)
  if (status !== "finished") {
    const closes = registrationClosesText(americano)
    return {
      state: "open",
      name,
      facts: [americanoDay(date), modalityText(americano), "Suma puntos para el Ranking y la Carrera", ...(closes ? [closes] : [])],
      notice: `${isPair(kind) ? "Se juega en pareja: alcanza con que se anote uno de los dos. " : ""}La inscripción se paga en el club.`,
      groups: categoryGroups(americano).map(({ title, options }) => ({
        title,
        levels: options.map(({ id, label }) => ({ id, label })),
      })),
    }
  }
  const categories = categoryGroups(americano).flatMap(({ title, options }) =>
    options.flatMap((o) => categoryResults({ ...o, group: title }, results)),
  )
  const shown = new Set(categories.map((c) => c.id))
  const entrants = results.filter((r) => shown.has(r.categoryId)).length
  const people = isPair(kind) ? plural(entrants, "pareja", "parejas") : plural(entrants, "jugador", "jugadores")
  return {
    state: "finished",
    name,
    facts: [
      americanoDay(date),
      // Solo lo que se jugó: una categoría sin resultados no se nombra.
      modalityText({ ...americano, categories: americano.categories.filter((c) => shown.has(c.id)) }),
      ...(entrants > 0 ? [`${plural(categories.length, "categoría", "categorías")}, ${people}`] : []),
    ],
    categories,
  }
}

/** Datos del formulario de inscripción. Cerrada, sin nombrar sus categorías. */
export function americanoRegistrationFacts(americano: PublicAmericano): string[] {
  const day = americanoDay(americano.date)
  if (!acceptsRegistration(americano)) return [day, modalityText({ ...americano, categories: [] })]
  const closes = registrationClosesText(americano)
  return [day, modalityText(americano), "Suma puntos para el Ranking", ...(closes ? [closes] : [])]
}
