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

/** Un cruce de un renglón no baja de acá: si no entra, va en dos. */
export const MIN_NAME_SIZE = 40
export const NAME_LINE = 0.9 // alto de renglón de los nombres

// Con 4 partidos o menos, cada nombre en su renglón y todo más grande.
const FEW = { matches: 4, name: 74, hour: 86, text: 30, gap: 12, maxRow: 250 }
const NORMAL = { name: 60, hour: 78, text: 27, gap: 9, maxRow: 190 }

export const VENUE = { size: 27, padX: 12, padTop: 6, padBottom: 3, border: 2, gap: 16 } as const
const VENUE_HEIGHT = VENUE.size + VENUE.padTop + VENUE.padBottom + 2 * VENUE.border
const ROW_AIR = 10 // la línea que separa y un respiro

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
  gap: number // entre los nombres y los datos
  detail: { venue: StoryMatch["venue"]; text: string; textSize: number; scale: number; height: number }
}

// ── Nombres ───────────────────────────────────────────────────

const run = (text: string, font: StoryFont = "name", scale = 1, before = 0): NameRun => ({ text, font, scale, before })
const nameRuns = ({ name, seed, known }: StorySide): NameRun[] => [
  known ? run(name) : run(name, "accent", 0.74),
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

function nameLines([a, b]: StoryMatch["sides"], few: boolean, measure: Measure): NameLine[] {
  const both = (size: number) => {
    const lines = [fitLine(nameRuns(a), size, measure), fitLine(nameRuns(b), size, measure)]
    const smallest = Math.min(...lines.map((l) => l.size))
    return lines.map((l) => ({ ...l, size: smallest }))
  }
  if (few) return both(FEW.name)
  const [first, ...rest] = nameRuns(b)
  const single = fitLine([...nameRuns(a), VS, { ...first, before: VS.before }, ...rest], NORMAL.name, measure)
  return single.size >= MIN_NAME_SIZE ? [single] : both(MIN_NAME_SIZE)
}

// ── Renglones ─────────────────────────────────────────────────

/**
 * Reparte el alto entre los partidos: todos iguales, salvo el que necesita más. Si juntos no
 * entran, `scale` achica todos por igual.
 */
export function shareHeight(needs: readonly number[], available: number, max: number): { heights: number[]; scale: number } {
  const total = needs.reduce((sum, n) => sum + n, 0)
  if (total > available) return { heights: needs.map((n) => (n * available) / total), scale: available / total }
  const tall = new Set<number>()
  for (;;) {
    const taken = [...tall].reduce((sum, i) => sum + needs[i], 0)
    const share = (available - taken) / (needs.length - tall.size)
    const more = needs.findIndex((n, i) => n > share && !tall.has(i))
    if (more < 0) return { heights: needs.map((n, i) => (tall.has(i) ? n : Math.min(share, max))), scale: 1 }
    tall.add(more)
  }
}

const NO_HOUR = ["Hora a", "confirmar"]

/** Los partidos de una imagen, de a hasta 8 (storyPages). */
export function layoutStory(matches: readonly StoryMatch[], measure: Measure): StoryRow[] {
  const few = matches.length <= FEW.matches
  const { hour: hourSize, text: textSize, gap, maxRow } = few ? FEW : NORMAL

  const rows = matches.map((match, i) => {
    const text = `${match.category} · ${match.round}`
    const venueWidth = match.venue
      ? measure(match.venue.name.toUpperCase(), "venue", VENUE.size) + 2 * (VENUE.padX + VENUE.border) + VENUE.gap
      : 0
    const detailScale = Math.min(1, WIDTH / (venueWidth + measure(text, "text", textSize)))
    const names = nameLines(match.sides, few, measure)
    const height = names.reduce((sum, l) => sum + l.size * NAME_LINE, 0) + gap + VENUE_HEIGHT * detailScale
    const hour = match.time ? [match.time] : NO_HOUR
    const repeated = i > 0 && matches[i - 1].time === match.time
    return { match, text, detailScale, names, height, hour: repeated ? null : hour }
  })

  const { heights, scale } = shareHeight(rows.map((r) => r.height + ROW_AIR), LIST.bottom - LIST.top, maxRow)
  return rows.map(({ match, text, detailScale, names, hour }, i) => ({
    top: LIST.top + heights.slice(0, i).reduce((sum, h) => sum + h, 0),
    height: heights[i],
    hour: hour && {
      lines: hour,
      size:
        scale *
        fitSize((s) => Math.max(...hour.map((line) => measure(line, "hour", s))), HOUR_WIDTH, hour.length > 1 ? 40 : hourSize),
    },
    names: names.map((l) => ({ ...l, size: l.size * scale })),
    gap: gap * scale,
    detail: {
      venue: match.venue,
      text,
      textSize: textSize * detailScale * scale,
      scale: detailScale * scale,
      height: VENUE_HEIGHT * detailScale * scale,
    },
  }))
}
