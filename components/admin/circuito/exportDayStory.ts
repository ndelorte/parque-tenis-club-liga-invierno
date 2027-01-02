// Dibuja la historia de Instagram con los partidos de un día (H9) en un <canvas> y la
// devuelve como JPEG. Solo corre en el navegador (panel).
//
// Diseño: bocetos/d5-cronograma. Qué partidos van sale de lib/circuito/dayStory.ts, los tamaños de
// lib/circuito/dayStoryLayout.ts y el lienzo, con la marca, de components/circuito/storyCanvas.ts.

import { ACCENT, C, LABEL, LEFT, RIGHT, SITE, startStory, TEXT, TITLE, W, type Pen, type Style, type StoryFonts } from "@/components/circuito/storyCanvas"
import { storyDayLabel, type StoryMatch } from "@/lib/circuito/dayStory"
import { fitSize, layoutStory, LIST, NAME_LINE, ROW_LINE, VENUE, type StoryFont, type StoryRow } from "@/lib/circuito/dayStoryLayout"
import { toJpeg } from "./exportBracketImage"

const ROW_STYLES: Record<StoryFont, Style> = {
  name: { family: "condensed", weight: 800, spacing: 0.005 },
  seed: { family: "condensed", weight: 500, spacing: 0.005 },
  accent: ACCENT,
  hour: { family: "condensed", weight: 900, spacing: -0.005 },
  venue: { family: "condensed", weight: 800, spacing: 0.04 },
  text: TEXT,
}

interface StoryHeader {
  tournament: string
  date: string // "AAAA-MM-DD"
  page: number // desde 1
  pages: number
}

function drawHeader(pen: Pen, { date, page, pages }: StoryHeader) {
  // "SÁBADO 6" / "DE FEBRERO". Un día largo ("MIÉRCOLES 28") se achica hasta entrar.
  const [, day, month] = /^(\S+ \d+) (.+)$/.exec(storyDayLabel(date).toUpperCase())!
  const daySize = fitSize((s) => pen.width(day, TITLE(-0.012), s), RIGHT - 60, 236)
  const dayBase = pen.baseline(TITLE(-0.012), 236, 388, 179.4)
  const monthBase = pen.baseline(TITLE(0), 99, 567.4, 89.2)
  // La J de "JUEVES" baja del renglón: sube lo justo para no pisar el mes (no lleva tilde, hay lugar).
  const gap = monthBase - pen.ink(month, TITLE(0), 99).up - dayBase - pen.ink(day, TITLE(-0.012), daySize).down
  pen.write(day, TITLE(-0.012), daySize, C.cal, 60, dayBase + Math.min(0, gap - 12))
  pen.write(month, TITLE(0), 99, C.cal, 60, monthBase)

  const subBase = pen.baseline(LABEL(0.03), 40, 682.6, 40)
  pen.write("PARTIDOS DEL DÍA", LABEL(0.03), 40, C.cal, LEFT, subBase)
  if (pages > 1) {
    const text = `${page} de ${pages}`
    pen.write(text, ACCENT, 34, C.gris, RIGHT - pen.width(text, ACCENT, 34), subBase)
  }
}

function drawRow(pen: Pen, { top, height, hour, names, drop, gap, detail }: StoryRow) {
  pen.rect(C.raya, 0, Math.round(top), W, ROW_LINE)
  const middle = top + ROW_LINE + (height - ROW_LINE) / 2

  if (hour) {
    const { lines, size } = hour
    const line = size * (lines.length > 1 ? 0.95 : 0.8)
    const first = middle + 3 - (line * lines.length) / 2
    lines.forEach((text, i) => {
      const y = pen.baseline(ROW_STYLES.hour, size, first + i * line, line)
      pen.write(lines.length > 1 ? text.toUpperCase() : text, ROW_STYLES.hour, size, lines.length > 1 ? C.gris : C.cal, LEFT, y)
    })
  }

  let y = middle - (names.reduce((sum, l) => sum + l.size * NAME_LINE, 0) + gap + detail.height) / 2
  for (const { runs, size } of names) {
    const base = pen.baseline(ROW_STYLES.name, size, y + drop, size * NAME_LINE)
    let x: number = LIST.x
    for (const { text, font, scale, before } of runs) {
      x = pen.write(text, ROW_STYLES[font], size * scale, font === "name" ? C.cal : C.gris, x + before * size, base)
    }
    y += size * NAME_LINE
  }

  y += gap
  const { venue, text, textSize, scale } = detail
  let x: number = LIST.x
  if (venue) {
    const name = venue.name.toUpperCase()
    const size = VENUE.size * scale
    const border = VENUE.border * scale
    const inset = border + VENUE.padX * scale
    const width = pen.width(name, ROW_STYLES.venue, size) + 2 * inset
    if (venue.other) {
      pen.rect(C.polvo, x, y, width, detail.height)
    } else {
      pen.ctx.strokeStyle = C.gris
      pen.ctx.lineWidth = border
      pen.ctx.strokeRect(x + border / 2, y + border / 2, width - border, detail.height - border)
    }
    const base = pen.baseline(ROW_STYLES.venue, size, y + border + VENUE.padTop * scale, size)
    pen.write(name, ROW_STYLES.venue, size, venue.other ? C.noche : C.cal, x + inset, base)
    x += width + VENUE.gap * scale
  }
  pen.write(text, ROW_STYLES.text, textSize, C.gris, x, pen.baseline(ROW_STYLES.text, textSize, y, detail.height))
}

export interface DayStoryOptions extends StoryHeader {
  matches: readonly StoryMatch[] // los de esta imagen
  fonts: StoryFonts
}

export async function renderDayStoryJpeg({ matches, fonts, ...header }: DayStoryOptions): Promise<Blob> {
  const { canvas, pen } = await startStory(fonts, {
    styles: Object.values(ROW_STYLES),
    text: JSON.stringify([header, matches]),
    flag: header.tournament,
    boardHeight: 770,
  })
  drawHeader(pen, header)

  const rows = layoutStory(matches, (text, font, size) => pen.width(text, ROW_STYLES[font], size))
  rows.forEach((row) => drawRow(pen, row))
  const last = rows[rows.length - 1]
  pen.rect(C.raya, 0, Math.round(last.top + last.height) - ROW_LINE, W, ROW_LINE)

  const footer = pen.baseline(LABEL(0.04), 34, 1690, 34)
  pen.write(SITE, LABEL(0.04), 34, C.cal, LEFT, footer)
  const note = "CUADROS Y RESULTADOS"
  pen.write(note, LABEL(0.04), 34, C.gris, RIGHT - pen.width(note, LABEL(0.04), 34), footer)
  return toJpeg(canvas)
}
