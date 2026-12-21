import { drawLineOrder, nextPowerOfTwo } from "./generateBracket"
import type { BracketSlotMatch } from "./syncBracketSlots"

// Repechaje de la eliminación simple (8+): entra quien pierde SU PRIMER
// partido, sea en la 1ª ronda o, si arrancó con bye, en la 2ª. Se va
// llenando a medida que se cargan resultados, pero el cuadro tiene forma
// fija desde que se genera el principal (así se dibuja como árbol):
//
// - Cada "origen" es un partido del principal donde alguien puede jugar su
//   primer partido: los partidos reales de la 1ª ronda y los de la 2ª con un
//   bye en alguno de sus dos lugares. Cada origen tiene un lugar fijo
//   ("línea") en el repechaje, en ese orden.
// - Las líneas se agrupan de a 2 en la 1ª ronda del repechaje. Mientras falte
//   jugar algún primer partido hay nextPowerOfTwo(orígenes) líneas (se va
//   llenando); cuando ya se jugaron todos, el repechaje pasa a ser un cuadro
//   de eliminación del tamaño justo entre los perdedores (6 → cuadro de 8
//   con 2 byes para los mejores sembrados), ver desiredRepechajeLineCount.
// - Una línea está pendiente hasta que se juega su origen. Si el perdedor no
//   estaba en su primer partido (ya había jugado) o no hay origen, la línea
//   queda vacía para siempre y su rival pasa solo (como un bye).

export type RepechajeLine = { kind: "pending" } | { kind: "filled"; id: string } | { kind: "empty" }

export interface RepechajeSource {
  matchId: string
  round: 1 | 2
}

const NO_ONE: ReadonlySet<string> = new Set()

const isBye = (m: BracketSlotMatch | undefined) => !!m && m.participantAId !== null && m.participantBId === null

// Partido de 1ª ronda contra un inscripto "A confirmar" (lib/circuito/toConfirm.ts):
// para el repechaje vale como un bye de su rival. Si no se confirma, el rival
// avanza sin jugar (se le da el partido por ganado) y su primer partido real es
// el de 2ª ronda. Devuelve ese rival, o null si no es el caso.
function rivalOfToConfirm(m: BracketSlotMatch | undefined, excluded: ReadonlySet<string>): string | null {
  if (!m || m.participantAId === null || m.participantBId === null) return null
  const aOut = excluded.has(m.participantAId)
  const bOut = excluded.has(m.participantBId)
  if (aOut === bOut) return null
  return aOut ? m.participantBId : m.participantAId
}

// Quien arranca sin jugar la 1ª ronda: por bye o por rival "A confirmar".
function byeLikeParticipant(m: BracketSlotMatch | undefined, excluded: ReadonlySet<string>): string | null {
  if (isBye(m)) return excluded.has(m!.participantAId!) ? null : m!.participantAId
  return rivalOfToConfirm(m, excluded)
}

// `excluded`: inscriptos "A confirmar". Nunca entran al repechaje, y el partido
// de 1ª ronda contra uno de ellos no es un origen (cuenta como bye del rival).
export function repechajeSources(matches: BracketSlotMatch[], excluded: ReadonlySet<string> = NO_ONE): RepechajeSource[] {
  const main = matches.filter((m) => m.bracket === "main")
  const byPosition = (round: number) => main.filter((m) => m.round === round).sort((a, b) => a.position - b.position)
  const round1 = byPosition(1)
  const round2 = byPosition(2)

  const real = round1.filter(
    (m) =>
      m.participantAId !== null &&
      m.participantBId !== null &&
      !excluded.has(m.participantAId) &&
      !excluded.has(m.participantBId),
  )
  const withBye = round2.filter(
    (m) =>
      byeLikeParticipant(round1[m.position * 2], excluded) !== null ||
      byeLikeParticipant(round1[m.position * 2 + 1], excluded) !== null,
  )

  return [
    ...real.map((m) => ({ matchId: m.id, round: 1 as const })),
    ...withBye.map((m) => ({ matchId: m.id, round: 2 as const })),
  ]
}

export function repechajeLineCount(sourceCount: number): number {
  return sourceCount < 2 ? 0 : nextPowerOfTwo(sourceCount)
}

// Partidos del repechaje por ronda (ronda 1 = líneas / 2, luego mitades).
export function repechajeShape(lineCount: number): number[] {
  const shape: number[] = []
  for (let n = lineCount / 2; n >= 1; n /= 2) shape.push(n)
  return shape
}

export function repechajeLines(matches: BracketSlotMatch[], excluded: ReadonlySet<string> = NO_ONE): RepechajeLine[] {
  const sources = repechajeSources(matches, excluded)
  const lineCount = repechajeLineCount(sources.length)
  const byId = new Map(matches.map((m) => [m.id, m]))
  const byeIds = new Set(
    matches
      .filter((m) => m.bracket === "main" && m.round === 1)
      .map((m) => byeLikeParticipant(m, excluded))
      .filter((id): id is string => id !== null),
  )

  return Array.from({ length: lineCount }, (_, k): RepechajeLine => {
    const source = sources[k]
    if (!source) return { kind: "empty" }
    const match = byId.get(source.matchId)!
    if (!match.winnerId) return { kind: "pending" }
    const loser = match.winnerId === match.participantAId ? match.participantBId : match.participantAId
    if (!loser || excluded.has(loser)) return { kind: "empty" }
    // En la 2ª ronda, solo cuenta quien venía de bye (o de un rival "A confirmar"): el otro ya había jugado.
    if (source.round === 2 && !byeIds.has(loser)) return { kind: "empty" }
    return { kind: "filled", id: loser }
  })
}

// Quién sale de un lugar del repechaje: un participante, nadie todavía
// (pending) o nadie nunca (empty).
type Outcome = { kind: "winner"; id: string } | { kind: "pending" } | { kind: "empty" }

const fromLine = (line: RepechajeLine | undefined): Outcome =>
  !line || line.kind === "empty" ? { kind: "empty" } : line.kind === "filled" ? { kind: "winner", id: line.id } : { kind: "pending" }

function outcomeOf(winnerId: string | null, inputs: [Outcome, Outcome]): Outcome {
  if (winnerId) return { kind: "winner", id: winnerId }
  if (inputs.some((i) => i.kind === "pending")) return { kind: "pending" }
  const winners = inputs.filter((i): i is { kind: "winner"; id: string } => i.kind === "winner")
  if (winners.length === 1) return winners[0] // el rival nunca va a llegar: pasa solo
  return winners.length === 2 ? { kind: "pending" } : { kind: "empty" }
}

// Dónde queda cada participante en la 1ª ronda del repechaje (lugar 2p = A del
// partido p, 2p+1 = B). Los movimientos manuales del organizador (intercambios,
// ver swapParticipants.ts) se respetan: quien ya está en un lugar y sigue
// siendo elegible se queda; a los que llegan se los pone en el lugar de su
// partido de origen, o en uno libre si ese lo ocupa otro.
function placeLines(natural: RepechajeLine[], currentSlots: Array<string | null>, slotCount: number): RepechajeLine[] {
  const lines = Array.from({ length: slotCount }, (_, k): RepechajeLine => natural[k] ?? { kind: "empty" })
  const eligible = new Map<string, number>()
  natural.forEach((line, k) => {
    if (line.kind === "filled") eligible.set(line.id, k)
  })

  const placed = new Map<number, string>()
  const placedIds = new Set<string>()
  currentSlots.slice(0, slotCount).forEach((id, k) => {
    if (id && eligible.has(id) && !placedIds.has(id)) {
      placed.set(k, id)
      placedIds.add(id)
    }
  })

  const rank = (k: number) => (lines[k].kind === "filled" ? 0 : lines[k].kind === "pending" ? 1 : 2)
  for (const [id, naturalK] of eligible) {
    if (placedIds.has(id)) continue
    const free = lines.map((_, k) => k).filter((k) => !placed.has(k))
    const k = free.includes(naturalK) ? naturalK : free.sort((a, b) => rank(a) - rank(b) || a - b)[0]
    if (k === undefined) continue
    placed.set(k, id)
    placedIds.add(id)
  }

  return lines.map((line, k): RepechajeLine => {
    const id = placed.get(k)
    if (id) return { kind: "filled", id }
    // Libre: su partido de origen sigue pendiente, o ya no va a llegar nadie.
    return line.kind === "pending" ? line : { kind: "empty" }
  })
}

const hasResult = (m: BracketSlotMatch) => !!m.winnerId || !!m.score

// Cantidad de lugares del repechaje que corresponde AHORA:
// - mientras falte jugar algún primer partido del principal, el máximo
//   posible (se va llenando);
// - cuando ya se jugaron todos, el repechaje es un cuadro de eliminación
//   entre los que perdieron su primer partido (6 jugadores → cuadro de 8
//   con 2 byes), así que se achica al tamaño justo;
// - si el repechaje ya tiene resultados, no se toca su forma.
export function desiredRepechajeLineCount(matches: BracketSlotMatch[], excluded: ReadonlySet<string> = NO_ONE): number {
  const rep = matches.filter((m) => m.bracket === "repechaje")
  if (rep.some(hasResult)) return rep.filter((m) => m.round === 1).length * 2

  const natural = repechajeLines(matches, excluded)
  if (natural.length === 0 || natural.some((l) => l.kind === "pending")) return natural.length
  const eligible = natural.filter((l) => l.kind === "filled").length
  return eligible < 2 ? 0 : nextPowerOfTwo(eligible)
}

// Con todos los primeros partidos jugados: los elegibles se ubican como en un
// cuadro de eliminación común (mejores sembrados con bye, ver drawLineOrder).
// Si los lugares ocupados ya son los que corresponden, se respeta el orden
// actual (así se conservan los intercambios manuales).
function layoutClosed(
  natural: RepechajeLine[],
  currentSlots: Array<string | null>,
  slotCount: number,
  seedOf: Map<string, number | null>,
): RepechajeLine[] {
  const eligible = natural
    .map((line, k) => ({ line, k }))
    .filter((e): e is { line: { kind: "filled"; id: string }; k: number } => e.line.kind === "filled")
    .map((e) => ({ id: e.line.id, k: e.k, seed: seedOf.get(e.line.id) ?? Number.POSITIVE_INFINITY }))
    .sort((a, b) => a.seed - b.seed || a.k - b.k)

  const order = drawLineOrder(slotCount) // posición en el ranking de cada lugar, de arriba abajo
  const canonical = Array.from({ length: slotCount }, (_, slot): RepechajeLine => {
    const entry = eligible[order[slot] - 1]
    return entry ? { kind: "filled", id: entry.id } : { kind: "empty" }
  })

  // Lugares que deben quedar ocupados. Quien ya está en uno de ellos se queda
  // (conserva los intercambios manuales); el resto va a su lugar del cuadro
  // o, si lo ocupa otro, a cualquiera libre.
  const occupied = new Set(canonical.flatMap((c, slot) => (c.kind === "filled" ? [slot] : [])))
  const eligibleIds = new Set(eligible.map((e) => e.id))
  const result: RepechajeLine[] = Array.from({ length: slotCount }, () => ({ kind: "empty" }))
  const placedIds = new Set<string>()
  currentSlots.slice(0, slotCount).forEach((id, slot) => {
    if (id && eligibleIds.has(id) && occupied.has(slot) && !placedIds.has(id)) {
      result[slot] = { kind: "filled", id }
      placedIds.add(id)
    }
  })
  for (const slot of [...occupied].sort((a, b) => a - b)) {
    const wanted = canonical[slot]
    if (wanted.kind !== "filled" || placedIds.has(wanted.id) || result[slot].kind === "filled") continue
    result[slot] = wanted
    placedIds.add(wanted.id)
  }
  for (const entry of eligible) {
    if (placedIds.has(entry.id)) continue
    const free = [...occupied].sort((a, b) => a - b).find((slot) => result[slot].kind !== "filled")
    if (free === undefined) break
    result[free] = { kind: "filled", id: entry.id }
    placedIds.add(entry.id)
  }
  return result
}

export interface RepechajeSlots {
  matchId: string
  participantAId: string | null
  participantBId: string | null
}

// Lugares que le corresponden a cada partido del repechaje. Devuelve null si
// las filas existentes no tienen la forma esperada (repechaje armado con el
// criterio anterior, ya en juego): ese se deja como está.
export function computeRepechajeSlots(
  matches: BracketSlotMatch[],
  seedOf: Map<string, number | null> = new Map(),
  excluded: ReadonlySet<string> = NO_ONE,
): RepechajeSlots[] | null {
  const naturalLines = repechajeLines(matches, excluded)
  const lineCount = desiredRepechajeLineCount(matches, excluded)
  const shape = repechajeShape(lineCount)
  const rep = matches.filter((m) => m.bracket === "repechaje")
  const round = (r: number) => rep.filter((m) => m.round === r).sort((a, b) => a.position - b.position)

  if (shape.length === 0 || rep.length !== shape.reduce((a, b) => a + b, 0)) return null
  if (!shape.every((count, i) => round(i + 1).length === count)) return null

  const currentSlots = round(1).flatMap((m) => [m.participantAId, m.participantBId])
  const closed = naturalLines.length > 0 && naturalLines.every((l) => l.kind !== "pending")
  const frozen = rep.some(hasResult)
  const lines =
    closed && !frozen
      ? layoutClosed(naturalLines, currentSlots, lineCount, seedOf)
      : placeLines(naturalLines, currentSlots, lineCount)

  const result: RepechajeSlots[] = []
  let previous: Outcome[] = []
  shape.forEach((_, i) => {
    const current = round(i + 1)
    const outcomes: Outcome[] = []
    current.forEach((m, p) => {
      const inputs: [Outcome, Outcome] =
        i === 0 ? [fromLine(lines[p * 2]), fromLine(lines[p * 2 + 1])] : [previous[p * 2] ?? { kind: "empty" }, previous[p * 2 + 1] ?? { kind: "empty" }]
      const id = (o: Outcome) => (o.kind === "winner" ? o.id : null)
      result.push({ matchId: m.id, participantAId: id(inputs[0]), participantBId: id(inputs[1]) })
      outcomes.push(outcomeOf(m.winnerId, inputs))
    })
    previous = outcomes
  })
  return result
}
