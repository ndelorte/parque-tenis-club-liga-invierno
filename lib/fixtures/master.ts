import type { DbMmCategory, DbMmEdition, DbMmGroup, DbMmMatch, DbMmParticipant } from "@/lib/data/mid-master/types"
import {
  drawFinalMaster,
  FINAL_MASTER_MAX_ENTRIES,
  FINAL_MASTER_MIN_ENTRIES,
  roundRobinPairs,
} from "@/lib/final-master/draw"
import { usesRules2027 } from "@/lib/circuito/season"
import type { ZoneTieChoice } from "@/lib/circuito/zoneTable"
import { buildMasterZone } from "@/lib/mid-master/masterZones"
import { FIXTURE_CATEGORIES, FIXTURE_PLAYER_NAMES, type FixtureCategory } from "./categories"
import type { IdFactory } from "./ids"
import type { Random } from "./random"
import { scheduleSlot } from "./schedule"
import { randomScore, walkoverScore } from "./scores"

export interface MasterTables {
  editions: DbMmEdition[]
  categories: DbMmCategory[]
  groups: DbMmGroup[]
  participants: DbMmParticipant[]
  matches: DbMmMatch[]
  // Lo que eligió el organizador en los empates de la Zona A (desde 2027).
  tieChoices: (ZoneTieChoice & { categoryId: string })[]
}

// Hasta dónde se jugó una categoría: zonas a medias, una semifinal jugada, la
// final por jugarse o todo terminado.
export type MasterStage = "zonas" | "semis" | "final" | "terminado"
const LIVE_STAGES: MasterStage[] = ["final", "semis", "zonas", "terminado"]
// Desde 2027, dos categorías en juego con un empate de tres en el primer puesto de la
// Zona A: una sin definir y otra ya resuelta por el organizador.
const LIVE_TIES: Record<number, "pendiente" | "resuelto"> = { 4: "pendiente", 5: "resuelto" }

export interface MasterInput {
  slug: string
  name: string
  year: number
  status: DbMmEdition["status"]
  createdAt: string
  // Días "YYYY-MM-DD" para los partidos por jugar.
  upcomingDays: string[]
  // Puntos de la temporada: categoría (slug) → jugador (id) → puntos.
  points: ReadonlyMap<string, ReadonlyMap<string, number>>
  playerIds: string[]
  random: Random
  nextId: IdFactory
}

// En el Master el nombre dice la modalidad ("Single Caballeros Primera").
function masterName({ name, type }: FixtureCategory): string {
  if (type === "single") return `Single ${name}`
  return name.startsWith("Doble") ? name : `Doble ${name}`
}

// Un Master completo: clasificados por puntos, zonas en serpentina, semifinales
// cruzadas y final, con el mismo sorteo que usa el panel.
export function addMaster(tables: MasterTables, input: MasterInput): void {
  const { random, nextId, createdAt } = input
  const editionId = nextId("mid_master_editions")
  tables.editions.push({
    id: editionId,
    slug: input.slug,
    name: input.name,
    year: input.year,
    status: input.status,
    created_at: createdAt,
  })

  const categories = FIXTURE_CATEGORIES.filter((c) => c.entrants.length >= FINAL_MASTER_MIN_ENTRIES)
  categories.forEach((source, index) => {
    const stage = input.status === "finished" ? "terminado" : LIVE_STAGES[index % LIVE_STAGES.length]
    const tie = input.status === "active" && usesRules2027(input.year) ? LIVE_TIES[index] : undefined
    const categoryId = nextId("mid_master_categories")
    const points = input.points.get(source.slug)

    const entries = source.entrants
      .map((people, order) => ({
        id: "",
        people: people.map((i) => input.playerIds[i]),
        name: people.map((i) => FIXTURE_PLAYER_NAMES[i]).join(" / "),
        loadOrder: order + 1,
        rankingPoints: people.reduce((sum, i) => sum + (points?.get(input.playerIds[i]) ?? 0), 0),
        rankingPosition: null,
      }))
      .sort((a, b) => b.rankingPoints - a.rankingPoints || a.loadOrder - b.loadOrder)
      .slice(0, FINAL_MASTER_MAX_ENTRIES)
      .map((entry, i) => ({ ...entry, id: nextId("mid_master_participants"), loadOrder: i + 1 }))
    const draw = drawFinalMaster(entries)
    const zoneSize = (zone: "A" | "B") => draw.filter((d) => d.zone === zone).length

    tables.categories.push({
      id: categoryId,
      edition_id: editionId,
      name: masterName(source),
      slug: source.slug,
      type: source.type === "single" ? "single" : "double",
      display_order: index + 1,
      group_size: Math.max(zoneSize("A"), zoneSize("B")),
      is_active: true,
      created_at: createdAt,
    })

    const participants = draw.map((d): DbMmParticipant => {
      const entry = entries.find((e) => e.id === d.id)!
      return {
        id: d.id,
        category_id: categoryId,
        name: entry.name,
        slug: null,
        seed: d.seed,
        group_name: d.zone,
        player_id: entry.people[0],
        player_2_id: entry.people[1] ?? null,
        display_order: entry.loadOrder,
        is_active: true,
        created_at: createdAt,
      }
    })
    tables.participants.push(...participants)
    const seedOf = new Map(draw.map((d) => [d.id, d.seed]))

    let upcoming = 0
    const match = (
      phase: string,
      groupId: string | null,
      order: number,
      [p1, p2]: [string | null, string | null],
      result: "jugado" | "wo" | "pendiente",
      tieWinner?: string, // ganador de un partido del empate, siempre 6-4 6-4
    ): DbMmMatch => {
      const winnerIsFirst = tieWinner ? tieWinner === p1 : !!p1 && !!p2 && random() < 0.7 === seedOf.get(p1)! < seedOf.get(p2)!
      const played = result !== "pendiente"
      const slot = upcoming
      if (!played) upcoming++
      const row: DbMmMatch = {
        id: nextId("mid_master_matches"),
        category_id: categoryId,
        group_id: groupId,
        phase,
        match_order: order,
        participant_1_id: p1,
        participant_2_id: p2,
        winner_participant_id: played ? (winnerIsFirst ? p1 : p2) : null,
        ...(played ? { scheduled_date: null, scheduled_time: null, venue_id: null } : scheduleSlot(index + slot, input.upcomingDays)),
        score: !played ? null : tieWinner ? (winnerIsFirst ? "6-4 6-4" : "4-6 4-6") : result === "wo" ? walkoverScore(winnerIsFirst) : randomScore(random, winnerIsFirst, phase === "final"),
        // Un WO del Master conserva "played" (migración 025).
        status: played ? "played" : "scheduled",
        is_walkover: result === "wo",
        observations: null,
        created_at: createdAt,
        updated_at: createdAt,
      }
      tables.matches.push(row)
      return row
    }

    const standings = (["A", "B"] as const).map((zone, zoneIndex) => {
      const groupId = nextId("mid_master_groups")
      tables.groups.push({
        id: groupId,
        category_id: categoryId,
        name: zone,
        display_order: zoneIndex + 1,
        created_at: createdAt,
      })
      const inZone = participants.filter((p) => p.group_name === zone)
      const zoneMatches = roundRobinPairs(inZone.map((p) => p.id)).map((pair, i) => {
        const pending = stage === "zonas" && i >= 3
        if (tie && zone === "A") {
          // Los tres mejores se ganan en ronda y todos le ganan al cuarto.
          const [top, low] = pair.map((id) => inZone.findIndex((p) => p.id === id)).toSorted((x, y) => x - y)
          return match("group", groupId, i + 1, pair, "jugado", inZone[top === 0 && low === 2 ? low : top].id)
        }
        return match("group", groupId, i + 1, pair, pending ? "pendiente" : zone === "B" && i === 1 ? "wo" : "jugado")
      })
      const tieChoices: ZoneTieChoice[] = []
      if (tie === "resuelto" && zone === "A") {
        const [first, second, third] = inZone.map((p) => p.id)
        tieChoices.push({ tiedIds: [first, second, third], pickedIds: [first, second] })
        tables.tieChoices.push({ categoryId, ...tieChoices[0] })
      }
      return buildMasterZone(inZone, zoneMatches, { year: input.year, tieChoices }).firstTwo
    })

    // Con un empate a definir, el organizador todavía no asignó a nadie.
    const [a, b] = stage === "zonas" || tie === "pendiente" ? [] : standings
    const semisPlayed = stage === "zonas" || tie === "pendiente" ? 0 : stage === "semis" ? 1 : 2
    const semis = [
      [a?.[0], b?.[1]],
      [b?.[0], a?.[1]],
    ].map(([first, second], i) =>
      match(
        "semifinal",
        null,
        i + 1,
        [first ?? null, second ?? null],
        i < semisPlayed ? "jugado" : "pendiente",
      ),
    )
    const bothDone = semisPlayed === 2
    match(
      "final",
      null,
      1,
      bothDone ? [semis[0].winner_participant_id, semis[1].winner_participant_id] : [null, null],
      stage === "terminado" ? "jugado" : "pendiente",
    )
  })
}
