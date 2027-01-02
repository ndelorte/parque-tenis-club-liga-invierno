// Modelo de la página del cuadro de una categoría por eliminación
// (product/circuito-2027-diseno.md, "Cuadro" y "Cuadro de 32"): qué se muestra
// en cada partido y con qué texto. Las reglas (ronda, set completo, W.O. y
// retiro, orden de categorías) y el armado del árbol salen de sus módulos.

import { nameLinks, type EntrantProfiles, type NameLinks } from "@/lib/players/profiles/links"
import { buildBracketTree, type BracketTree } from "./bracketTree"
import { categoryProgress, eliminationProgress, type CategoryMatchRow, type CategoryRound } from "./categoryRound"
import { formatLabel } from "./categoryStatus"
import { displayWidthEm, titleLines, twoLinesWidthEm } from "./displayText"
import type { EditionStatus } from "./editionStatus"
import { orderRankedCategories, type RankedCategory } from "./fixedCategories"
import { CIRCUITO_FORMAT_SPEC } from "./formatSpec"
import { nextPowerOfTwo, selectDrawRule } from "./generateBracket"
import { categoryWhen, type MatchWhen, type WhenByMatch } from "./matchWhen"
import { isCompleteSet, isCompleteSuperTiebreak, matchEndingMark, winnerSideOf, type PlayedMatchRow } from "./matchTally"
import { MONTH_NAMES } from "./seasonCalendar"
import { isToConfirmParticipant, type MaybeToConfirm } from "./toConfirm"
import { categoryFullName, shownSeed, STATUS_TEXT } from "./tournamentLanding"
import type { Venue } from "./venues"

const LARGEST_DRAW = 32

export interface DrawParticipantInput extends MaybeToConfirm {
  id: string
  seed: number | null
  profiles?: EntrantProfiles
}

export interface DrawSide {
  name: string
  links?: NameLinks
  seed: number | null // solo los primeros 8
  known: boolean // false: "Por definir" o "A confirmar"
  result: "won" | "lost" | null
  longestWordEm: number // para que la palabra más larga entre en su caja
  widthEm: number // el nombre entero, con su número de preclasificado
  twoLinesEm: number // lo mismo, repartido en dos renglones
}

export interface DrawCell {
  games: [string, string] // un casillero por lado
  wonBy: 0 | 1 | null // null: set cortado, no lo ganó nadie
}

export interface DrawMatch {
  id: string
  label: string | null // "Semifinal 1"; null en la primera ronda
  sides: [DrawSide, DrawSide]
  // bye: pase libre. done: jugado. ready: se conocen los dos y falta jugarlo.
  // waiting: falta saber quién juega.
  state: "bye" | "done" | "ready" | "waiting"
  cells: DrawCell[]
  ending: { side: 0 | 1; label: "W.O." | "Ret." } | null
  // Marcador guardado que no se puede separar en sets: se muestra tal cual.
  rawScore: string | null
  schedule: MatchWhen | null // día, hora y sede, solo del que falta jugar
  fed: boolean // los dos partidos anteriores ya tienen quien pase
  story: string // el partido entero, para lector de pantalla
}

export interface DrawPair {
  matches: DrawMatch[]
  next: string | null // dónde se enfrentan los ganadores, para lector de pantalla
}

export interface DrawRound {
  title: string
  tab: string // nombre corto de la pestaña
  pairs: DrawPair[]
}

export type DrawBody =
  | {
      kind: "tree"
      size: number
      rounds: DrawRound[]
      current: number // ronda en juego; con todo jugado, la final
      champion: string | null
      championLinks?: NameLinks
    }
  // Cuadro importado que no se puede armar como árbol: los partidos por ronda.
  | { kind: "list"; sections: { title: string; matches: DrawMatch[] }[] }
  | { kind: "too_big"; size: number }
  | { kind: "not_drawn" }

interface RoundNames {
  short: string
  tiny: string // cuadro de 32: las cinco pestañas entran a 320 px
  match: string
  next: string
}
// Por distancia a la final: 0 = final … 4 = 16avos.
const ROUND_NAMES: RoundNames[] = [
  { short: "Final", tiny: "Final", match: "Final", next: "la final" },
  { short: "Semis", tiny: "Semis", match: "Semifinal", next: "la semifinal" },
  { short: "Cuartos", tiny: "4tos", match: "Cuartos", next: "cuartos" },
  { short: "Octavos", tiny: "8vos", match: "Octavos", next: "octavos" },
  { short: "16avos", tiny: "16avos", match: "16avos", next: "16avos" },
]

/** Ronda de un partido: "Cuartos", "Semifinal". Antes de los 16avos no tiene nombre corto. */
export const matchRoundName = (roundsToFinal: number, label = ""): string => ROUND_NAMES[roundsToFinal]?.match ?? label

// ── Un partido ───────────────────────────────────────────────────────────────

// "7-6(4)" es un set con el detalle del tie-break; "[10-8]", un súper tie-break.
// null: algún set no se puede interpretar.
function setsOf(score: string | null): [string, string][] | null {
  const sets: [string, string][] = []
  for (const part of score?.trim().split(/\s+/).filter(Boolean) ?? []) {
    const match = /^(\d{1,2})-(\d{1,2})(?:\(\d+\))?$/.exec(part) ?? /^\[(\d{1,2})-(\d{1,2})\]$/.exec(part)
    if (!match) return null
    sets.push([match[1], match[2]])
  }
  return sets.length <= 3 ? sets : null
}

// Quién ganó un set. Uno cortado por retiro no lo gana nadie. El tercero de un
// retiro nunca terminó, aunque los puntos del súper tie-break parezcan un 7-6.
function setWinner([a, b]: [string, string], index: number, retired: boolean): 0 | 1 | null {
  const games = [Number(a), Number(b)] as const
  const third = index === 2
  if (third && retired) return null
  const complete = isCompleteSet(...games) || (third && isCompleteSuperTiebreak(...games))
  return complete ? (games[0] > games[1] ? 0 : 1) : null
}

export type Participants = ReadonlyMap<string, DrawParticipantInput & { shownName: string }>

const nameWidths = (name: string, seed: number | null) => {
  const whole = seed ? `${name} (${seed})` : name
  return {
    longestWordEm: Math.max(...name.split(/\s+/).map(displayWidthEm)),
    widthEm: displayWidthEm(whole),
    twoLinesEm: twoLinesWidthEm(whole),
  }
}

/** El mismo lugar con otro texto, por ejemplo de dónde sale quien falta. */
export const renamedSide = (side: DrawSide, name: string): DrawSide => ({
  ...side,
  name,
  links: undefined,
  ...nameWidths(name, side.seed),
})

function toSide(id: string | null, participants: Participants, result: DrawSide["result"]): DrawSide {
  const participant = id ? participants.get(id) : undefined
  const name = participant?.shownName ?? "Por definir"
  const seed = participant ? shownSeed(participant.seed) : null
  return {
    name,
    links: nameLinks(name, participant?.profiles),
    seed,
    known: !!participant && !isToConfirmParticipant(participant),
    result,
    ...nameWidths(name, seed),
  }
}

export function matchStory(match: Omit<DrawMatch, "story">): string {
  const [a, b] = match.sides.map((s) => (s.seed ? `${s.name}, preclasificado ${s.seed}` : s.name))
  const tell = () => {
    if (match.state === "bye") return `${a}, pase libre.`
    if (match.state === "ready") return `Por jugarse: ${a} contra ${b}.`
    if (match.state === "waiting") return a === b ? `${a}.` : `${a} contra ${b}.`
    const winner = match.sides[0].result === "won" ? 0 : 1
    const sets = match.cells.map(({ games }) => `${games[winner]}-${games[1 - winner]}`).join(" ")
    const ending = match.ending && (match.ending.label === "W.O." ? "por walkover" : "por retiro")
    const parts = [`${winner ? b : a} le ganó a ${winner ? a : b}`, match.rawScore ?? sets, ending]
    return `${parts.filter(Boolean).join(", ")}.`
  }
  const story = match.schedule ? `${tell()} ${match.schedule.spoken}.` : tell()
  return match.label ? `${match.label}. ${story}` : story
}

export function toMatch(
  id: string,
  row: PlayedMatchRow,
  participants: Participants,
  { label = null, isBye = false, fed = false, schedule = null }: Partial<Pick<DrawMatch, "label" | "fed" | "schedule">> & { isBye?: boolean },
): DrawMatch {
  const winner = isBye ? null : winnerSideOf(row)
  const result = (side: "A" | "B") => (winner ? (winner === side ? "won" : "lost") : null)
  const sides: DrawMatch["sides"] = [
    toSide(row.participant_a_id, participants, result("A")),
    toSide(row.participant_b_id, participants, result("B")),
  ]
  const ending = isBye ? null : matchEndingMark(row)
  // Un W.O. se guarda con un 6-0 6-0 que no se jugó: va solo la marca.
  const score = winner && ending?.label !== "W.O." ? row.score : null
  const sets = setsOf(score)
  const match: Omit<DrawMatch, "story"> = {
    id,
    label,
    sides,
    state: isBye ? "bye" : winner ? "done" : sides.every((s) => s.known) ? "ready" : "waiting",
    cells: (sets ?? []).map((games, i) => ({ games, wonBy: setWinner(games, i, row.is_retirement === true) })),
    ending: ending && { side: ending.side === "A" ? 0 : 1, label: ending.label },
    rawScore: sets ? null : score,
    schedule: isBye || winner ? null : schedule,
    fed,
  }
  return { ...match, story: matchStory(match) }
}

// ── Un cuadro (el principal o el repechaje) ──────────────────────────────────

const numbered = (name: string, index: number, count: number) => (count > 1 ? `${name} ${index + 1}` : name)

function treeRounds(
  tree: BracketTree,
  rows: ReadonlyMap<string, CategoryMatchRow>,
  participants: Participants,
  when: WhenByMatch,
): DrawRound[] {
  const total = tree.rounds.length
  const isDefined = (r: number, i: number) => {
    const m = tree.rounds[r]?.matches[i]
    return !!m && (m.isBye || m.winnerId !== null)
  }
  return tree.rounds.map((round, r) => {
    const names = ROUND_NAMES[total - 1 - r]
    const following = tree.rounds[r + 1]
    const matches = round.matches.map((m, i) =>
      toMatch(
        m.id,
        // Los pases libres de un importado no tienen fila propia.
        rows.get(m.id) ?? {
          participant_a_id: m.a?.id ?? null,
          participant_b_id: null,
          winner_id: null,
          score: null,
          is_walkover: false,
        },
        participants,
        {
          label: r > 0 ? numbered(names.match, i, round.matches.length) : null,
          isBye: m.isBye,
          schedule: when.get(m.id),
          fed: r > 0 && isDefined(r - 1, 2 * i) && isDefined(r - 1, 2 * i + 1),
        },
      ),
    )
    const pairs: DrawPair[] = []
    for (let i = 0; i < matches.length; i += 2) {
      pairs.push({
        matches: matches.slice(i, i + 2),
        next: following ? numbered(ROUND_NAMES[total - 2 - r].next, i / 2, following.matches.length) : null,
      })
    }
    return { title: round.label, tab: total === ROUND_NAMES.length ? names.tiny : names.short, pairs }
  })
}

// Ronda en juego del repechaje: la primera con un partido listo para jugarse. No
// alcanza con que haya un lugar vacío, porque ahí se puede pasar sin rival.
function repechajeRound(rounds: DrawRound[]): number {
  const firstWith = (state: DrawMatch["state"]) =>
    rounds.findIndex((r) => r.pairs.some((p) => p.matches.some((m) => m.state === state)))
  const finished = rounds[rounds.length - 1].pairs[0].matches[0].state === "done"
  const open = [firstWith("ready"), firstWith("waiting")].find((i) => i >= 0)
  return finished || open === undefined ? rounds.length - 1 : open
}

// En la mitad de abajo del repechaje, quien pasa sin rival queda guardado en el
// lugar B. Se lo muestra como cualquier pase libre (jugador en A, B vacío) una
// vez que ya figura en la segunda ronda; antes, todavía espera rival.
function withByesOnSideA(rows: readonly CategoryMatchRow[]): CategoryMatchRow[] {
  const advanced = new Set(
    rows.filter((m) => m.round_number === 2).flatMap((m) => [m.participant_a_id, m.participant_b_id]),
  )
  return rows.map((m) =>
    m.round_number === 1 && !m.participant_a_id && m.participant_b_id && advanced.has(m.participant_b_id)
      ? { ...m, participant_a_id: m.participant_b_id, participant_b_id: null }
      : m,
  )
}

export interface DrawInput {
  drawSize: number
  participants: readonly DrawParticipantInput[]
  shownNames: Record<string, string> // en dobles, solo apellidos
  matches: readonly CategoryMatchRow[] // todos los de la categoría
  venues: readonly Venue[] | null // null: no se pudieron leer
}

function buildBody(
  { participants, shownNames, matches, venues }: DrawInput,
  rows: readonly CategoryMatchRow[],
  // mainRound: ronda de la categoría; null si es el repechaje, que no la define.
  { expectedSize, mainRound }: { expectedSize: number; mainRound: CategoryRound | null },
): DrawBody {
  if (rows.length === 0) return { kind: "not_drawn" }
  const byId: Participants = new Map(
    participants.map((p) => [p.id, { ...p, shownName: shownNames[p.id] ?? p.display_name }]),
  )
  const when = categoryWhen(matches, venues)
  const tree = buildBracketTree(
    rows.map((m) => ({ ...m, status: "" })),
    Object.fromEntries(participants.map((p) => [p.id, { name: p.display_name, seed: p.seed }])),
    { fromPanel: mainRound === null },
  )
  const size = tree ? 2 ** tree.rounds.length : expectedSize
  if (size > LARGEST_DRAW) return { kind: "too_big", size }

  if (!tree) {
    const sections = new Map<string, DrawMatch[]>()
    const staged = eliminationProgress(rows).matches.toSorted(
      (a, b) => a.match.round_number - b.match.round_number || a.match.position - b.match.position,
    )
    for (const { match, round } of staged) {
      const isBye = match.round_number === 1 && !!match.participant_a_id && !match.participant_b_id
      const list = sections.get(round.label) ?? []
      list.push(toMatch(match.id, match, byId, { isBye, schedule: when.get(match.id) }))
      sections.set(round.label, list)
    }
    return { kind: "list", sections: [...sections].map(([title, matches]) => ({ title, matches })) }
  }

  const rounds = treeRounds(tree, new Map(rows.map((m) => [m.id, m])), byId, when)
  const last = rounds.length - 1
  const current = !mainRound
    ? repechajeRound(rounds)
    : mainRound.kind === "elimination"
      ? Math.max(0, last - mainRound.roundsToFinal)
      : last
  // En campeones, nombre completo también en dobles.
  const winner = tree.champion ? byId.get(tree.champion.id) : undefined
  const champion = winner?.display_name ?? null
  const championLinks = nameLinks(champion ?? "", winner?.profiles)
  return { kind: "tree", size, rounds, current, champion, championLinks }
}

// ── La página ────────────────────────────────────────────────────────────────

export interface DrawPage {
  title: [string] | [string, string] // "Single Caballeros" / "Tercera"
  round: string | null // null: no hay cuadro a la vista, no se anuncia una ronda
  detail: [string, string] // "En juego, diciembre 2026." y "Cuadro de 8, 8 inscriptos"
  main: DrawBody
  repechaje: DrawBody | null
}

export function buildDrawPage(
  edition: { month: number; year: number; status: EditionStatus },
  category: RankedCategory,
  input: DrawInput,
): DrawPage {
  const { drawSize, matches } = input
  const { round } = categoryProgress({ year: edition.year, drawSize, matches, tieChoices: [] }) // sin zonas no hay empates
  const expectedSize = nextPowerOfTwo(drawSize)
  const main = buildBody(input, matches.filter((m) => m.bracket === "main"), { expectedSize, mainRound: round })
  const repechaje = matches.filter((m) => m.bracket === "repechaje")
  return {
    title: titleLines(categoryFullName(category)),
    round: main.kind === "tree" || main.kind === "list" ? round.label : null,
    detail: [
      `${STATUS_TEXT[edition.status]}, ${MONTH_NAMES[edition.month - 1].toLowerCase()} ${edition.year}.`,
      `${formatLabel(drawSize)}, ${drawSize} ${category.type === "single" ? "inscriptos" : "parejas"}`,
    ],
    main,
    // Lo juegan los que pierden su primer partido: a lo sumo, la mitad.
    repechaje:
      repechaje.length > 0
        ? buildBody(input, withByesOnSideA(repechaje), { expectedSize: expectedSize / 2, mainRound: null })
        : null,
  }
}

// Categorías del torneo para el selector, en el orden fijo por nivel. Solo las
// que tienen página: con cuadro o zonas armados. `twoZones`: las importadas de dos
// zonas, que no tienen draw_size (drawFormat.ts).
export function categoryOptions<C extends RankedCategory & { draw_size: number | null }>(
  categories: readonly C[],
  year: number,
  twoZones: ReadonlySet<C> = new Set(),
): { slug: string; name: string }[] {
  const playable = categories.filter((c) =>
    c.draw_size === null ? twoZones.has(c) : selectDrawRule(c.draw_size, CIRCUITO_FORMAT_SPEC),
  )
  return orderRankedCategories(playable, year).map((c) => ({ slug: c.slug, name: categoryFullName(c) }))
}
