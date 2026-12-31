import { AMERICANO_STEPS, awardsPoints, type AmericanoKind, type AmericanoStep } from "@/lib/circuito/americanos"
import type { Database } from "@/lib/supabase/types"
import { FIXTURE_CATEGORIES } from "./categories"
import type { IdFactory } from "./ids"

type Tables = Database["public"]["Tables"]

export interface AmericanoTables {
  americanos: Tables["circuito_americanos"]["Row"][]
  categories: Tables["circuito_americano_categories"]["Row"][]
  results: Tables["circuito_americano_results"]["Row"][]
}

interface AmericanoPlan {
  days: number // desde hoy; negativo, ya se jugó
  kind: AmericanoKind
  categories: string[]
  state: "published" | "loading" | "registration_open" | "upcoming"
  withoutWinner?: boolean // Aniversario publicado sin el equipo ganador
  withoutClosingDate?: boolean
  movedFrom?: string // su fecha original en el calendario 2027
}

const SINGLE = "caballeros-segunda-single"

// Cinco publicados de la misma categoría: uno ya venció en el Ranking de 12 meses y, de los
// otros cuatro, a quien los jugó todos no le cuenta uno.
const EVERY_STATE: AmericanoPlan[] = [
  { days: -380, kind: "single", categories: [SINGLE], state: "published" },
  { days: -300, kind: "single", categories: [SINGLE, "damas-segunda-single"], state: "published" },
  { days: -200, kind: "single", categories: [SINGLE], state: "published" },
  { days: -150, kind: "aniversario", categories: [], state: "published" },
  { days: -120, kind: "doble", categories: ["caballeros-segunda-dobles"], state: "published" },
  { days: -90, kind: "single", categories: [SINGLE], state: "published" },
  { days: -60, kind: "mixto", categories: ["mixto-segunda-dobles"], state: "published" },
  { days: -30, kind: "single", categories: [SINGLE], state: "published" },
  { days: -1, kind: "single", categories: [SINGLE], state: "loading" },
  { days: 20, kind: "doble", categories: ["caballeros-intermedia-dobles", "damas-segunda-dobles"], state: "registration_open" },
  { days: 60, kind: "mixto", categories: [], state: "upcoming", movedFrom: "2027-07-09" },
]

// Tres abiertos a la vez, dos el mismo día, en las tres modalidades.
const SEVERAL_OPEN: AmericanoPlan[] = [
  { days: -40, kind: "mixto", categories: ["mixto-primera-dobles", "mixto-segunda-dobles"], state: "published" },
  { days: -20, kind: "aniversario", categories: [], state: "published", withoutWinner: true },
  { days: 10, kind: "doble", categories: ["caballeros-segunda-dobles"], state: "registration_open" },
  {
    days: 10,
    kind: "single",
    categories: [SINGLE, "caballeros-mas50-primera-single", "damas-segunda-single"],
    state: "registration_open",
    withoutClosingDate: true,
  },
  { days: 25, kind: "mixto", categories: ["mixto-intermedia-dobles", "mixto-segunda-dobles"], state: "registration_open" },
  { days: 60, kind: "doble", categories: ["damas-primera-dobles"], state: "upcoming" },
]

const PLANS = { americanos: EVERY_STATE, perfiles: EVERY_STATE, "americanos-abiertos": SEVERAL_OPEN }
export const hasAmericanos = (scenario: string): scenario is keyof typeof PLANS => Object.hasOwn(PLANS, scenario)

// Un cuadro de 16: un campeón, un subcampeón, dos semifinalistas...
const STEP_OF_PLACE: AmericanoStep[] = [1, 1, 2, 4, 4, 4].flatMap((count, i) => Array(count).fill(AMERICANO_STEPS[i].id))

/** Americanos con fechas relativas a hoy. `addDays` suma días a una fecha "AAAA-MM-DD". */
export function buildAmericanos(
  scenario: keyof typeof PLANS,
  today: string,
  playerIds: readonly string[],
  nextId: IdFactory,
  addDays: (date: string, days: number) => string,
): AmericanoTables {
  const tables: AmericanoTables = { americanos: [], categories: [], results: [] }
  for (const [turn, plan] of PLANS[scenario].entries()) {
    const { days, kind, categories, state } = plan
    const date = addDays(today, days)
    const created_at = `${date}T12:00:00.000Z`
    const americano_id = nextId("circuito_americanos")
    tables.americanos.push({
      id: americano_id,
      date,
      kind,
      awards_points: awardsPoints(kind),
      status: state === "published" ? "finished" : "upcoming",
      registration_open: state === "registration_open",
      registration_closes_on: state === "registration_open" && !plan.withoutClosingDate ? addDays(date, -3) : null,
      winner_team: kind === "aniversario" && state === "published" && !plan.withoutWinner ? "Los Lapachos del Fondo" : null,
      calendar_date: plan.movedFrom ?? null,
      created_at,
    })
    for (const slug of categories) {
      const category_id = nextId("circuito_americano_categories")
      tables.categories.push({ id: category_id, americano_id, category_slug: slug, created_at })
      if (state !== "published" && state !== "loading") continue

      // Los últimos anotados de la categoría, en otro orden cada vez: algunos no jugaron
      // ningún torneo mensual y figuran solo por los americanos.
      const { entrants } = FIXTURE_CATEGORIES.find((c) => c.slug === slug)!
      const playing = entrants.slice(-STEP_OF_PLACE.length)
      for (const [i, step] of STEP_OF_PLACE.slice(0, playing.length).entries()) {
        const people = playing[(i + turn * 3) % playing.length]
        const pair = people.length > 1 ? `${category_id.slice(0, -4)}${String(1000 + i)}` : null
        for (const [order, person] of people.entries()) {
          tables.results.push({
            id: nextId("circuito_americano_results"),
            category_id,
            player_id: playerIds[person],
            step,
            pair_id: pair,
            pair_order: pair ? (order === 0 ? 1 : 2) : null,
            created_at,
          })
        }
      }
    }
  }
  return tables
}
