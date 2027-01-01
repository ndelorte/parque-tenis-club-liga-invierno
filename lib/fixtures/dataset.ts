import { assignSeedsFromRanking } from "@/lib/circuito/assignSeedsFromRanking"
import { buildAnnualRanking, type AnnualRankingRow } from "@/lib/circuito/buildAnnualRanking"
import { calculateRankingPoints } from "@/lib/circuito/calculateRankingPoints"
import { CIRCUITO_FORMAT_SPEC } from "@/lib/circuito/formatSpec"
import { selectDrawRule } from "@/lib/circuito/generateBracket"
import { isLivePointsEdition } from "@/lib/circuito/livePoints"
import { pointsByPlayer } from "@/lib/circuito/pointsByPlayer"
import { isGrandSlamMonth } from "@/lib/circuito/pointsTable"
import { usesRules2027 } from "@/lib/circuito/season"
import { pointsUnder2027Rules } from "@/lib/circuito/tournamentLivePoints"
import { TO_CONFIRM_NAME } from "@/lib/circuito/toConfirm"
import type {
  CircuitoCategoryRow,
  CircuitoEditionRow,
  CircuitoMatchRow,
  CircuitoParticipantRow,
  CircuitoRankingPointsRow,
} from "@/lib/data/circuito/types"
import { getArgentinaDateKey, getArgentinaMonth, getArgentinaYear } from "@/lib/dates/argentina"
import { finalMasterSlug } from "@/lib/final-master/categories"
import type { Database } from "@/lib/supabase/types"
import { buildAmericanos, hasAmericanos, type AmericanoTables } from "./americanos"
import { FIXTURE_CATEGORIES, FIXTURE_PLAYER_NAMES, type FixtureCategory } from "./categories"
import { buildDraw, FINISHED, type DrawInput, type DrawProgress } from "./circuitoDraw"
import { createIdFactory } from "./ids"
import { addMaster, type MasterTables } from "./master"
import { MISSING_TABLE, type FixtureRow, type FixtureTables } from "./memoryClient"
import type { FixtureScenario } from "./mode"
import { buildProfileExamples } from "./profiles"
import { pick, seededRandom } from "./random"
import { FIXTURE_VENUES, scheduleDraw } from "./schedule"

type PlayerRow = Database["public"]["Tables"]["players"]["Row"]
type ZoneTieChoiceRow = Database["public"]["Tables"]["circuito_zone_tie_choices"]["Row"]

// Calendario 2027 (product/reglas-circuito-del-parque.md, "Temporada 2027").
const TOURNAMENT_NAMES = [
  "Australia Open", "Argentina Open", "Miami Open", "Monte Carlo", "Roland Garros", "Halle Open",
  "Wimbledon", "Cincinnati Open", "US Open", "China Open", "Paris Open", "Belgrado Open",
]
const MID_MASTER_MONTH = 7

// Cómo está una categoría dentro de un torneo. `size`: inscriptos.
interface CategoryPlan {
  size: number
  // "sin-partidos": con la cantidad de inscriptos fijada, pero sin cruces.
  progress: DrawProgress | "sin-sortear" | "sin-partidos"
  withWalkover?: boolean
  withRetirement?: boolean
  zoneTie?: DrawInput["zoneTie"]
  withToConfirm?: boolean
}
type EditionPlan = Record<string, CategoryPlan>

const at = (round: number, played: number): DrawProgress => ({ round, played })

// Torneo en juego: una categoría en cada situación que el sitio tiene que mostrar.
const IN_PLAY: EditionPlan = {
  "caballeros-primera-single": { size: 8, progress: at(3, 0) }, // final con los dos finalistas
  "caballeros-intermedia-single": { size: 16, progress: at(3, 1) }, // un finalista y una semifinal pendiente
  "caballeros-segunda-single": { size: 32, progress: at(2, 5), withWalkover: true, withRetirement: true }, // octavos
  "caballeros-tercera-single": { size: 27, progress: at(1, 6), withToConfirm: true }, // 16avos, con pases libres
  "caballeros-mas50-primera-single": { size: 4, progress: at(1, 4), withWalkover: true }, // zona única con final
  "caballeros-mas50-segunda-single": { size: 5, progress: at(1, 6) }, // zona única sin final
  "damas-primera-single": { size: 4, progress: at(1, 6), zoneTie: { place: 1 } }, // zona terminada con triple empate
  "damas-intermedia-single": { size: 6, progress: at(2, 1) }, // dos zonas, una semifinal jugada
  "damas-segunda-single": { size: 7, progress: at(1, 5) }, // dos zonas en juego
  "caballeros-primera-dobles": { size: 8, progress: FINISHED },
  "caballeros-intermedia-dobles": { size: 12, progress: at(2, 2) }, // cuartos, con pases libres
  "caballeros-segunda-dobles": { size: 16, progress: at(1, 0) }, // sorteada, sin resultados
  "damas-primera-dobles": { size: 4, progress: at(2, 0), zoneTie: { place: 1, resolved: true } }, // triple empate que resolvió el organizador
  "damas-intermedia-dobles": { size: 4, progress: at(1, 6), zoneTie: { place: 2 } }, // triple empate en el segundo puesto
  "damas-segunda-dobles": { size: 6, progress: "sin-sortear" },
  "mixto-intermedia-dobles": { size: 8, progress: at(2, 0) },
}

const JUST_STARTED: EditionPlan = {
  "caballeros-primera-single": { size: 8, progress: at(1, 2) },
  "caballeros-segunda-single": { size: 32, progress: at(1, 5) },
  "caballeros-tercera-single": { size: 40, progress: at(1, 3) }, // cuadro de 64
  "damas-segunda-single": { size: 7, progress: at(1, 2) },
  "caballeros-segunda-dobles": { size: 8, progress: "sin-partidos" },
  "mixto-intermedia-dobles": { size: 8, progress: at(1, 0) },
}

// Pocas categorías (lista normal, no compacta), con dobles en semifinales.
const FEW_IN_PLAY: EditionPlan = {
  "caballeros-intermedia-single": { size: 10, progress: at(2, 1) },
  "caballeros-segunda-single": { size: 9, progress: at(3, 1) },
  "caballeros-tercera-single": { size: 8, progress: at(2, 0) },
  "caballeros-segunda-dobles": { size: 6, progress: at(1, 3) },
  "mixto-intermedia-dobles": { size: 8, progress: at(2, 0) },
}

const SECOND_IN_PLAY: EditionPlan = {
  "caballeros-primera-single": { size: 16, progress: at(3, 1) },
  "damas-segunda-single": { size: 8, progress: at(2, 1) },
  "caballeros-segunda-dobles": { size: 8, progress: FINISHED },
}

const FINISHED_SIZES = [8, 16, 12, 6, 32, 4, 24, 5, 10, 7]

// Torneo terminado: casi todas las categorías, con tamaños variados.
function finishedPlan(seed: string): EditionPlan {
  const random = seededRandom(`plan:${seed}`)
  const plan: EditionPlan = {}
  for (const category of FIXTURE_CATEGORIES) {
    if (random() < 0.15) continue
    const size = Math.min(pick(random, FINISHED_SIZES), category.entrants.length)
    plan[category.slug] = { size, progress: FINISHED, withWalkover: random() < 0.3 }
  }
  return plan
}

interface PlannedEdition {
  year: number
  month: number
  status: CircuitoEditionRow["status"]
  plan: EditionPlan
  registrationOpen?: boolean
  registrationClosesOn?: string
}

function planEditions(scenario: FixtureScenario, year: number, month: number): PlannedEdition[] {
  const plans: PlannedEdition[] = []
  // El año anterior entero más el actual: alcanza para el año en curso y para
  // los últimos 12 meses.
  const withRegistration =
    scenario === "inscripcion-abierta" ||
    scenario === "varias-inscripciones" ||
    scenario === "americanos-abiertos" ||
    scenario === "sin-migracion-035"
  // Hasta cuántos meses después del actual está abierta la inscripción.
  const openUntil =
    scenario === "varias-inscripciones" ? 2 : withRegistration || scenario === "proximos-con-inscripcion" ? 1 : 0
  // Los que tienen la inscripción abierta siempre están cargados, aunque sean del año siguiente.
  const last = Math.max(openUntil, 12 - month)
  for (let offset = -(month - 1) - 12; offset <= last; offset++) {
    const index = year * 12 + (month - 1) + offset
    const edition = { year: Math.floor(index / 12), month: (index % 12) + 1 }
    const upcoming = { ...edition, status: "upcoming" as const, plan: {} }
    const finished = () => ({
      ...edition,
      status: "finished" as const,
      plan: finishedPlan(`${edition.year}-${edition.month}`),
    })
    const active = (plan: EditionPlan) => ({ ...edition, status: "active" as const, plan })

    if (offset > 0) {
      // Con dos abiertas, la primera tiene la fecha de cierre cargada y la otra no.
      const closing = scenario === "varias-inscripciones" && offset === 1 ? { registrationClosesOn: closingDate(edition) } : {}
      plans.push({ ...upcoming, registrationOpen: offset <= openUntil, ...closing })
    }
    else if (offset === 0) {
      if (scenario === "sin-torneo") plans.push(upcoming)
      else if (scenario === "proximo-con-inscripcion" || scenario === "proximos-con-inscripcion") plans.push({ ...upcoming, registrationOpen: true })
      else if (scenario === "master-en-juego") plans.push(finished())
      else plans.push(active(scenario === "inicio" ? JUST_STARTED : withRegistration ? FEW_IN_PLAY : IN_PLAY))
    } else if (offset === -1 && (scenario === "varios-en-juego" || scenario === "tres-en-juego")) plans.push(active(SECOND_IN_PLAY))
    else plans.push(finished())
  }
  return plans
}

const firstDayOf = (year: number, month: number) => `${year}-${String(month).padStart(2, "0")}-01T12:00:00.000Z`

// Tres días antes de que empiece el mes del torneo.
const closingDate = ({ year, month }: { year: number; month: number }) => addDays(firstDayOf(year, month).slice(0, 10), -3)

function addDays(dateKey: string, days: number): string {
  const date = new Date(`${dateKey}T12:00:00.000Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

const slugify = (name: string) =>
  name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-")

export function buildFixtureTables(scenario: FixtureScenario, now: Date = new Date()): FixtureTables {
  const players: PlayerRow[] = []
  const editions: CircuitoEditionRow[] = []
  const categories: CircuitoCategoryRow[] = []
  const participants: CircuitoParticipantRow[] = []
  const matches: CircuitoMatchRow[] = []
  const rankingPoints: CircuitoRankingPointsRow[] = []
  const tieChoices: ZoneTieChoiceRow[] = []
  const master: MasterTables = { editions: [], categories: [], groups: [], participants: [], matches: [], tieChoices: [] }
  let americanos: AmericanoTables = { americanos: [], categories: [], results: [] }
  let profileTables: Record<string, FixtureRow[]> = {}

  if (scenario !== "vacio") {
    const year = getArgentinaYear(now)
    const month = getArgentinaMonth(now)
    const nextId = createIdFactory()
    const today = getArgentinaDateKey(now)
    const upcomingDays = [0, 1, 2].map((days) => addDays(today, days))
    const history: (AnnualRankingRow & { year: number; categorySlug: string })[] = []

    for (const name of FIXTURE_PLAYER_NAMES) {
      const [last, first] = name.split(" ")
      const createdAt = firstDayOf(year - 1, 1)
      players.push({
        id: nextId("players"),
        first_name: first,
        last_name: last,
        display_name: name,
        slug: `ejemplo-${slugify(name)}`,
        active: true,
        created_at: createdAt,
        updated_at: createdAt,
      })
    }

    // Orden del ranking para sembrar: el del año en curso o, si todavía no hay,
    // el del año anterior (reglas-circuito-del-parque.md, "Seeding").
    const rankingOrder = (slug: string, editionYear: number): string[] => {
      const rows = history.filter((h) => h.categorySlug === slug)
      const current = rows.filter((h) => h.year === editionYear)
      return buildAnnualRanking(current.length > 0 ? current : rows).entries.map((e) => e.playerId)
    }

    const addCategory = (edition: CircuitoEditionRow, source: FixtureCategory, order: number, plan?: CategoryPlan) => {
      const createdAt = edition.created_at
      const random = seededRandom(`${edition.slug}:${source.slug}`)
      const category: CircuitoCategoryRow = {
        id: nextId("circuito_categories"),
        edition_id: edition.id,
        name: source.name,
        slug: source.slug,
        type: source.type,
        draw_size: plan && plan.progress !== "sin-sortear" ? plan.size : null,
        sort_order: order,
        created_at: createdAt,
        updated_at: createdAt,
      }
      categories.push(category)
      if (!plan) return

      const entered = source.entrants.slice(0, plan.size).map((people, i): CircuitoParticipantRow => {
        const toConfirm = !!plan.withToConfirm && i === plan.size - 1
        const enteredAt = new Date(Date.parse(createdAt) + i * 1000).toISOString()
        return {
          id: nextId("circuito_participants"),
          category_id: category.id,
          player_id: toConfirm ? null : players[people[0]].id,
          player_2_id: toConfirm || people.length < 2 ? null : players[people[1]].id,
          display_name: toConfirm ? TO_CONFIRM_NAME : people.map((p) => players[p].display_name).join(" / "),
          seed: null,
          created_at: enteredAt,
          updated_at: enteredAt,
        }
      })
      participants.push(...entered)
      if (plan.progress === "sin-sortear" || plan.progress === "sin-partidos") return

      const ranking = rankingOrder(source.slug, edition.year)
      const seeds = assignSeedsFromRanking(
        entered.map((p) => ({ id: p.id, playerId: p.player_id, player2Id: p.player_2_id })),
        ranking,
        CIRCUITO_FORMAT_SPEC.seededCount,
      )
      for (const p of entered) p.seed = seeds.get(p.id) ?? null

      const { matches: drawn, tieChoices: resolved } = buildDraw({
        year: edition.year,
        categoryId: category.id,
        participants: entered,
        progress: plan.progress,
        createdAt,
        random,
        nextId,
        withWalkover: plan.withWalkover,
        withRetirement: plan.withRetirement,
        zoneTie: plan.zoneTie,
      })
      if (edition.status === "active") scheduleDraw(drawn, upcomingDays, order)
      matches.push(...drawn)
      for (const { zone, tiedIds, pickedIds } of resolved) {
        tieChoices.push({
          id: nextId("circuito_zone_tie_choices"),
          category_id: category.id,
          master_category_id: null,
          zone,
          tied_ids: [...tiedIds],
          picked_ids: [...pickedIds],
          created_at: createdAt,
          updated_at: createdAt,
        })
      }

      const points = usesRules2027(edition.year)
        ? pointsUnder2027Rules({
            year: edition.year,
            month: edition.month,
            drawSize: plan.size,
            participants: entered,
            matches: drawn,
            tieChoices: resolved,
          })
        : pointsByPlayer(
            entered,
            calculateRankingPoints({
              format: selectDrawRule(plan.size, CIRCUITO_FORMAT_SPEC)!.format,
              participants: entered.map((p) => ({ id: p.id, seed: p.seed })),
              matches: drawn.map((m) => ({
                bracket: m.bracket,
                round: m.round_number,
                position: m.position,
                zone: m.zone,
                participantAId: m.participant_a_id,
                participantBId: m.participant_b_id,
                winnerId: m.winner_id,
                score: m.score,
              })),
              isGrandSlam: isGrandSlamMonth(edition.month),
              live: isLivePointsEdition(edition.slug),
            }),
          )
      for (const [playerId, value] of points) {
        rankingPoints.push({
          id: nextId("circuito_ranking_points"),
          player_id: playerId,
          category_id: category.id,
          edition_id: edition.id,
          points: value,
          computed_at: createdAt,
        })
        history.push({
          playerId,
          playerName: players.find((p) => p.id === playerId)!.display_name,
          editionId: edition.id,
          editionName: edition.name,
          month: edition.month,
          points: value,
          year: edition.year,
          categorySlug: source.slug,
        })
      }
    }

    for (const planned of planEditions(scenario, year, month)) {
      const edition: CircuitoEditionRow = {
        id: nextId("circuito_editions"),
        slug: `circuito-${planned.year}-${String(planned.month).padStart(2, "0")}`,
        name: TOURNAMENT_NAMES[planned.month - 1],
        month: planned.month,
        year: planned.year,
        status: planned.status,
        registration_open: planned.registrationOpen ?? false,
        registration_closes_on: planned.registrationClosesOn ?? null,
        created_at: firstDayOf(planned.year, planned.month),
      }
      editions.push(edition)
      FIXTURE_CATEGORIES.forEach((source, order) => addCategory(edition, source, order, planned.plan[source.slug]))
    }

    const seasonPoints = (seasonYear: number, untilMonth: number) => {
      const bySlug = new Map<string, Map<string, number>>()
      for (const h of history) {
        if (h.year !== seasonYear || h.month > untilMonth) continue
        const totals = bySlug.get(h.categorySlug) ?? new Map<string, number>()
        totals.set(h.playerId, (totals.get(h.playerId) ?? 0) + h.points)
        bySlug.set(h.categorySlug, totals)
      }
      return bySlug
    }
    const addSpecial = (kind: "mid" | "final", specialYear: number, status: "active" | "finished") => {
      const slug = kind === "mid" ? `mid-master-${specialYear}` : finalMasterSlug(specialYear)
      addMaster(master, {
        slug,
        name: kind === "mid" ? "Mid Master" : "Final Master",
        year: specialYear,
        status,
        createdAt: firstDayOf(specialYear, kind === "mid" ? MID_MASTER_MONTH : 12),
        upcomingDays,
        points: seasonPoints(specialYear, kind === "mid" ? MID_MASTER_MONTH - 1 : 12),
        playerIds: players.map((p) => p.id),
        random: seededRandom(slug),
        nextId,
      })
      for (const { categoryId, tiedIds, pickedIds } of master.tieChoices.splice(0)) {
        tieChoices.push({
          id: nextId("circuito_zone_tie_choices"),
          category_id: null,
          master_category_id: categoryId,
          zone: "A",
          tied_ids: [...tiedIds],
          picked_ids: [...pickedIds],
          created_at: today,
          updated_at: today,
        })
      }
    }

    addSpecial("mid", year - 1, "finished")
    addSpecial("final", year - 1, "finished")
    if (scenario === "master-en-juego") {
      addSpecial("mid", year, "active")
      addSpecial("final", year, "active")
    } else {
      if (month > MID_MASTER_MONTH) addSpecial("mid", year, "finished")
      if (scenario === "tres-en-juego") addSpecial("final", year, "active")
    }
    if (hasAmericanos(scenario)) americanos = buildAmericanos(scenario, today, players.map((p) => p.id), nextId, addDays)
    if (scenario === "perfiles") {
      const examples = buildProfileExamples(players, year, nextId, { participants, matches })
      players.push(...examples.people)
      profileTables = examples.tables
    }
  }

  const without035 = scenario === "sin-migracion-035"
  const tables = {
    players,
    circuito_editions: editions,
    circuito_categories: categories,
    circuito_participants: participants,
    circuito_matches: matches,
    circuito_ranking_points: rankingPoints,
    circuito_zone_tie_choices: tieChoices,
    circuito_venues: scenario === "vacio" ? [] : FIXTURE_VENUES,
    mid_master_editions: master.editions,
    mid_master_categories: master.categories,
    mid_master_groups: master.groups,
    mid_master_participants: master.participants,
    mid_master_matches: master.matches,
    circuito_americanos: without035 ? MISSING_TABLE : americanos.americanos,
    circuito_americano_categories: without035 ? MISSING_TABLE : americanos.categories,
    circuito_americano_results: without035 ? MISSING_TABLE : americanos.results,
  }
  return { ...profileTables, ...tables } as unknown as Record<keyof typeof tables, FixtureRow[]>
}
