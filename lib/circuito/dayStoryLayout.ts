// Medidas de la historia del cronograma del día (H9; referencia aprobada:
// bocetos/d5-cronograma): cómo se achica o se parte cada renglón para que nada se corte ni
// se salga. Lógica pura: el ancho de cada texto lo da quien dibuja.

import type { StoryMatch, StorySide } from "./dayStory"

export type StoryFont = "name" | "seed" | "accent" | "hour" | "venue" | "text"
export type Measure = (text: string, font: StoryFont, size: number) => number

/** Instagram tapa 250 px de arriba y 300 de abajo: la lista termina antes. */
export const LIST = { top: 752.6, bottom: 1620, hourX: 64, x: 252, right: 1016 } as const
const WIDTH = LIST.right - LIST.x
const HOUR_WIDTH = LIST.x - LIST.hourX - 12

/**
 * Los nombres no bajan de acá: un cruce que no entra en un renglón va en dos. La excepción es
 * un nombre más ancho que la imagen, que se achica para no cortarse.
 */
export const MIN_NAME_SIZE = 40
export const NAME_LINE = 0.9 // alto de renglón de los nombres
/** Dónde va la base en ese renglón, y cuánto suben la tilde de una mayúscula y baja una "g" (medido en la tipografía). */
export const NAME_INK = { base: 0.75, up: 0.844, down: 0.203 } as const

// Con 4 partidos o menos, cada nombre en su renglón y todo más grande.
const FEW = { matches: 4, name: 74, hour: 86, text: 30, gap: 12, maxRow: 250 }
const NORMAL = { name: 60, hour: 78, text: 27, gap: 9, maxRow: 190 }

export const VENUE = { size: 27, padX: 12, padTop: 6, padBottom: 3, border: 2, gap: 16 } as const
const VENUE_HEIGHT = VENUE.size + VENUE.padTop + VENUE.padBottom + 2 * VENUE.border
export const ROW_LINE = 2 // la línea que separa los partidos
const ROW_AIR = 5 // esa línea y un respiro: con 8 partidos entran nombres de 60 px

export interface NameRun {
  text: string
  font: StoryFont
  scale: number // contra el tamaño del renglón
  before: number // aire a la izquierda, también contra el tamaño del renglón
}

export interface NameLine {
  runs: NameRun[]
  size: number
}

export interface StoryRow {
  top: number
  height: number
  hour: { lines: string[]; size: number } | null // null: la misma que el de arriba
  names: NameLine[]
  drop: number // cuánto bajan los nombres, dentro de `gap`, para que una tilde no pise la línea de arriba
  gap: number // entre los nombres y los datos
  detail: { venue: StoryMatch["venue"]; text: string; textSize: number; scale: number; height: number }
}

// ── Nombres ───────────────────────────────────────────────────

const run = (text: string, font: StoryFont = "name", scale = 1, before = 0): NameRun => ({ text, font, scale, before })
const nameRuns = ({ name, seed }: StorySide): NameRun[] => [
  run(name),
  ...(seed ? [run(` (${seed})`, "seed", 0.8)] : []),
]
const VS: NameRun = run("vs", "accent", 0.5, 0.11)

const lineWidth = (runs: readonly NameRun[], size: number, measure: Measure) =>
  runs.reduce((sum, r) => sum + r.before * size + measure(r.text, r.font, size * r.scale), 0)

/** El tamaño más grande, desde `size`, con el que entra en `width`. Nunca se corta. */
export function fitSize(widthAt: (size: number) => number, width: number, size: number): number {
  let fitted = size
  while (fitted > 2 && widthAt(fitted) > width) fitted -= 2
  return fitted
}

const fitLine = (runs: NameRun[], size: number, measure: Measure): NameLine => ({
  runs,
  size: fitSize((s) => lineWidth(runs, s, measure), WIDTH, size),
})

function nameLines([a, b]: StoryMatch["sides"], few: boolean, largest: number, measure: Measure): NameLine[] {
  const both = (size: number) => {
    const lines = [fitLine(nameRuns(a), size, measure), fitLine(nameRuns(b), size, measure)]
    const smallest = Math.min(...lines.map((l) => l.size))
    return lines.map((l) => ({ ...l, size: smallest }))
  }
  if (few) return both(largest)
  const [first, ...rest] = nameRuns(b)
  const single = fitLine([...nameRuns(a), VS, { ...first, before: VS.before }, ...rest], largest, measure)
  return single.size >= MIN_NAME_SIZE ? [single] : both(MIN_NAME_SIZE)
}

// ── Renglones ─────────────────────────────────────────────────

/** Reparte el alto entre los partidos: todos iguales, salvo el que necesita más. Juntos tienen que entrar. */
export function shareHeight(needs: readonly number[], available: number, max: number): number[] {
  const tall = new Set<number>()
  for (;;) {
    const taken = [...tall].reduce((sum, i) => sum + needs[i], 0)
    const share = (available - taken) / (needs.length - tall.size)
    const more = needs.findIndex((n, i) => n > share && !tall.has(i))
    if (more < 0) return needs.map((n, i) => (tall.has(i) ? n : Math.min(share, max)))
    tall.add(more)
  }
}

const sum = (numbers: readonly number[]) => numbers.reduce((total, n) => total + n, 0)
const namesHeight = (names: readonly NameLine[]) => sum(names.map((l) => l.size * NAME_LINE))

/** Con el renglón justo, centra lo dibujado (de la tilde a la "g") entre la línea y los datos. Con lugar, no lo mueve. */
function namesDrop(names: readonly NameLine[], gap: number, height: number, detailHeight: number): number {
  const above = (height - ROW_LINE - namesHeight(names) - gap - detailHeight) / 2
  const accent = (NAME_INK.up - NAME_INK.base) * names[0].size
  const descender = (NAME_INK.base + NAME_INK.down - NAME_LINE) * names[names.length - 1].size
  return Math.max(0, (accent - above + gap - descender) / 2)
}

const NO_HOUR = ["Hora a", "confirmar"]

/** Los partidos de una imagen, de a hasta 8 (storyPages). */
export function layoutStory(matches: readonly StoryMatch[], measure: Measure): StoryRow[] {
  const few = matches.length <= FEW.matches
  const { name: nameSize, hour: hourSize, text: textSize, gap, maxRow } = few ? FEW : NORMAL
  const available = LIST.bottom - LIST.top

  const details = matches.map(({ category, round, venue }) => {
    const text = `${category} · ${round}`
    const venueWidth = venue
      ? measure(venue.name.toUpperCase(), "venue", VENUE.size) + 2 * (VENUE.padX + VENUE.border) + VENUE.gap
      : 0
    return { text, scale: Math.min(1, WIDTH / (venueWidth + measure(text, "text", textSize))) }
  })
  const detailsHeight = sum(details.map((d) => gap + VENUE_HEIGHT * d.scale))

  // Si no entran todos, primero se achican los nombres, hasta 40 px, y recién después los datos.
  const namesAt = (largest: number) => matches.map((m) => nameLines(m.sides, few, largest, measure))
  const room = available - ROW_AIR * matches.length
  let size = nameSize
  let names = namesAt(size)
  while (size > MIN_NAME_SIZE && sum(names.map(namesHeight)) + detailsHeight > room) names = namesAt((size -= 2))
  const shrink = Math.min(1, (room - sum(names.map(namesHeight))) / detailsHeight)

  const needs = matches.map((_, i) => namesHeight(names[i]) + (gap + VENUE_HEIGHT * details[i].scale) * shrink + ROW_AIR)
  const heights = shareHeight(needs, available, maxRow)
  return matches.map((match, i) => {
    const lines = match.time ? [match.time] : NO_HOUR
    const repeated = i > 0 && matches[i - 1].time === match.time
    const scale = details[i].scale * shrink
    const detailHeight = VENUE_HEIGHT * scale
    return {
      top: LIST.top + sum(heights.slice(0, i)),
      height: heights[i],
      hour: repeated
        ? null
        : {
            lines,
            size: Math.min(
              fitSize((s) => Math.max(...lines.map((line) => measure(line, "hour", s))), HOUR_WIDTH, lines.length > 1 ? 40 : hourSize),
              (heights[i] - ROW_AIR) / lines.length,
            ),
          },
      names: names[i],
      drop: namesDrop(names[i], gap * shrink, heights[i], detailHeight),
      gap: gap * shrink,
      detail: { venue: match.venue, text: details[i].text, textSize: textSize * scale, scale, height: detailHeight },
    }
  })
}
