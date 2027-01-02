// Dibuja las imágenes para compartir de un jugador (J5): resumen, cara a cara y título. Solo corre
// en el navegador. Qué dicen sale de lib/players/profiles/shareStories.ts; el lienzo, con la marca y
// la franja, de storyCanvas.ts. Diseño: bocetos/d7-perfil/compartir.html.
//
// Compartir es solo para el jugador con su cuenta (J6): todavía no lo importa ninguna página. Con
// una llamada alcanza: downloadBlob(await renderPlayerStoryJpeg(story, circuitoFontFamilies), nombre).
//
// Instagram tapa 250 px de arriba, donde solo va la marca, y 300 de abajo: todo termina antes de 1620.
// Ningún texto se corta: el que no entra se achica.

import { toJpeg } from "@/components/admin/circuito/exportBracketImage"
import { fitSize, shareHeight } from "@/lib/circuito/dayStoryLayout"
import { balancedLines } from "@/lib/circuito/displayText"
import type { HeadToHeadStory, PlayerStory, SummaryStory, TitleStory } from "@/lib/players/profiles/shareStories"
import { ACCENT, C, LABEL, LEFT, RIGHT, SITE, startStory, TEXT, TITLE, W, type Pen, type StoryFonts } from "./storyCanvas"

const WIDTH = RIGHT - LEFT
const NAME = TITLE(-0.012)
const PLAIN = TITLE(0)
const SMALL = LABEL(0.03)
const LINE = 2 // las líneas que separan los renglones

type Tally = HeadToHeadStory["tally"]

// ── Piezas ───────────────────────────────────────────────────────────────────

type Ink = ReturnType<Pen["ink"]>

/** De la base de un renglón a la del siguiente: `tight`, o más si una tilde de abajo pisa al de arriba, o su J al de abajo. */
const lineStep = (above: Ink, below: Ink, size: number, tight: number) => Math.max(tight, above.down + below.up + 0.05 * size)

/** El nombre en hasta dos renglones del mismo tamaño: el más grande, desde `largest`, con el que entra en `room` de alto. */
function nameBlock(pen: Pen, name: string, largest: number, room: number) {
  const lines = balancedLines(name.toUpperCase())
  const at = (size: number) => {
    const [first, second] = lines.map((line) => pen.ink(line, NAME, size))
    const step = second ? lineStep(first, second, size, 0.76 * size) : 0
    return { step, height: first.up + step }
  }
  const widest = (size: number) => Math.max(...lines.map((line) => pen.width(line, NAME, size)))
  const size = fitSize((s) => Math.max(widest(s) / (WIDTH + 12), at(s).height / room), 1, largest)
  return { lines, size, ...at(size) }
}

/** Con el último renglón apoyado en `bottom`. Devuelve dónde empieza lo dibujado. */
function drawName(pen: Pen, { lines, size, step, height }: ReturnType<typeof nameBlock>, bottom: number, align: "left" | "right" = "left"): number {
  lines.forEach((line, i) => {
    const x = align === "left" ? LEFT - 6 : RIGHT + 6 - pen.width(line, NAME, size)
    pen.write(line, NAME, size, C.cal, x, bottom - step * (lines.length - 1 - i))
  })
  return bottom - height
}

const tallyWidth = (pen: Pen, { won, lost }: Tally, size: number) =>
  pen.width(`${won}`, PLAIN, size) + pen.width("a", ACCENT, 0.3 * size) + 0.096 * size + pen.width(`${lost}`, PLAIN, size)

/** "7 a 2", con la "a" chica y levantada. */
function drawTally(pen: Pen, { won, lost }: Tally, size: number, x: number, y: number, color: string, accent: string) {
  const gap = 0.048 * size
  const a = pen.write(`${won}`, PLAIN, size, color, x, y) + gap
  pen.write(`${lost}`, PLAIN, size, color, pen.write("a", ACCENT, 0.3 * size, accent, a, y - 0.15 * size) + gap, y)
}

interface ListRow {
  label: string
  name: string
  score?: string
  highlighted?: boolean
}

/** Renglones de lado a lado: dato chico, torneo y, a la derecha, el marcador. Todos los torneos al mismo tamaño. */
function drawList(pen: Pen, rows: readonly ListRow[], top: number, { height, x, size, labelSize }: { height: number; x: number; size: number; labelSize: number }) {
  const upper = rows.map((r) => ({ ...r, label: r.label.toUpperCase(), name: r.name.toUpperCase(), score: r.score?.toUpperCase() ?? "" }))
  const widest = (s: number) =>
    Math.max(...upper.map((r) => pen.width(r.name, PLAIN, s) + (r.score ? 0.6 * s + pen.width(r.score, PLAIN, s) : 0)))
  const nameSize = fitSize(widest, RIGHT - x, size)
  upper.forEach(({ label, name, score, highlighted }, i) => {
    const y = top + i * height
    const middle = y + height / 2 + 4
    if (highlighted) {
      pen.rect(C.tablero, 0, y, W, height)
      pen.polygon(C.polvo, [[0, y + LINE], [x - 30, y + LINE], [x - 64, y + height], [0, y + height]])
    }
    pen.rect(C.raya, 0, y, W, LINE)
    const style = highlighted ? TITLE(0.03) : SMALL
    const fitted = fitSize((s) => pen.width(label, style, s), x - LEFT - (highlighted ? 64 : 16), labelSize)
    pen.write(label, style, fitted, highlighted ? C.noche : C.gris, LEFT, pen.baseline(style, fitted, middle - fitted / 2, fitted))
    const base = pen.baseline(PLAIN, nameSize, middle - nameSize / 2, nameSize)
    pen.write(name, PLAIN, nameSize, C.cal, x, base)
    pen.write(score, PLAIN, nameSize, C.cal, RIGHT - pen.width(score, PLAIN, nameSize), base)
  })
  pen.rect(C.raya, 0, top + rows.length * height - LINE, W, LINE)
}

function drawCategory(pen: Pen, category: string, top: number) {
  const text = category.toUpperCase()
  const size = fitSize((s) => pen.width(text, SMALL, s), WIDTH, 44)
  pen.write(text, SMALL, size, C.gris, LEFT, pen.baseline(SMALL, size, top, 44))
}

// ── Las tres imágenes ────────────────────────────────────────────────────────

function drawSummary(pen: Pen, { name, category, ranking, record, titles, results }: SummaryStory) {
  drawName(pen, nameBlock(pen, name, 290, 431), 809)
  drawCategory(pen, category, 867)

  // Solo los números que hay, todos del mismo tamaño. Cada uno ocupa lo mismo, salvo el que necesita más.
  const cells: { value: string | Tally; label: string }[] = [
    ...(ranking ? [{ value: `${ranking}°`, label: "en el Ranking" }] : []),
    ...(record ? [{ value: record, label: "ganados y perdidos" }] : []),
    ...(titles ? [{ value: `${titles}`, label: titles === 1 ? "título" : "títulos" }] : []),
  ]
  const top = 1007
  const indent = (i: number) => (i ? 32 : 0)
  const needs = (size: number) =>
    cells.map(({ value, label }, i) => {
      const width = typeof value === "string" ? pen.width(value, PLAIN, size) : tallyWidth(pen, value, size)
      return indent(i) + Math.max(width, pen.width(label, TEXT, 30)) + 24
    })
  if (cells.length > 0) {
    const size = fitSize((s) => needs(s).reduce((sum, n) => sum + n, 0), WIDTH, 170)
    pen.rect(C.cal, LEFT, top, WIDTH, 8)
    let left = LEFT
    shareHeight(needs(size), WIDTH, WIDTH).forEach((width, i) => {
      const { value, label } = cells[i]
      const x = left + indent(i)
      const base = pen.baseline(PLAIN, 170, top + 30, 142.8)
      const color = i ? C.cal : C.polvo
      if (i) pen.rect(C.raya, left, top + 8, LINE, 215)
      if (typeof value === "string") pen.write(value, PLAIN, size, color, x, base)
      else drawTally(pen, value, size, x, base, color, C.gris)
      pen.write(label, TEXT, 30, C.gris, x, pen.baseline(TEXT, 30, top + 187, 36))
      left += width
    })
  }

  if (results.length > 0) {
    const rows = results.map(({ label, tournament, isTitle }) => ({ label, name: tournament, highlighted: isTitle }))
    drawList(pen, rows, cells.length > 0 ? 1274 : 1060, { height: 92, x: 330, size: 60, labelSize: 40 })
  }
}

function drawHeadToHead(pen: Pen, { names, tally, meetings }: HeadToHeadStory) {
  const room = 275
  const [player, rival] = names.map((name) => nameBlock(pen, name, 180, room))
  drawName(pen, player, 627)

  const size = fitSize((s) => tallyWidth(pen, tally, s), WIDTH - 160, 270)
  const half = tallyWidth(pen, tally, size) / 2
  const [left, right] = [W / 2 - half - 80, W / 2 + half + 80]
  pen.polygon(C.polvo, [[left + 50, 662], [right, 662], [right - 50, 926], [left, 926]])
  const center = 662 + 34 + 108 // el número queda centrado aunque se achique
  drawTally(pen, tally, size, W / 2 - half, pen.baseline(PLAIN, size, center - size / 2, size), C.noche, C.noche)

  drawName(pen, rival, 946 + rival.height, "right")
  drawList(pen, meetings.map(({ date, tournament, score }) => ({ label: date, name: tournament, score })), 1259, { height: 84, x: 250, size: 52, labelSize: 36 })
}

/** Sin final para mostrar, todo baja y el lugar no queda vacío. */
const titleShift = ({ final }: TitleStory) => (final ? 0 : 130)

function drawTitle(pen: Pen, story: TitleStory) {
  const { label, name, category, final } = story
  const shift = titleShift(story)
  const top = drawName(pen, nameBlock(pen, name, 290, 468), 1005 + shift)
  pen.write(label.toUpperCase(), PLAIN, 150, C.polvo, LEFT - 4, top - 42)
  drawCategory(pen, category, 1063 + shift)
  if (!final) return

  pen.rect(C.cal, LEFT, 1277, WIDTH, 8)
  pen.write("FINAL", SMALL, 40, C.gris, LEFT, pen.baseline(SMALL, 40, 1311, 40))
  const rivals = final.rivals.map((rival, i) => `${i ? "y" : "a"} ${rival}`.toUpperCase())
  const score = final.score.toUpperCase()
  const widest = (s: number) => Math.max(...rivals.map((rival) => pen.width(rival, PLAIN, s)))
  // El marcador va al lado del rival si entra a un buen tamaño; si no, en otro renglón.
  const beside = fitSize((s) => widest(s) + 0.5 * s + pen.width(score, PLAIN, s), WIDTH, 76)
  const below = beside < 56
  const size = below ? fitSize((s) => Math.max(widest(s), pen.width(score, PLAIN, s)), WIDTH, rivals.length > 1 ? 68 : 76) : beside
  const lines = below ? [...rivals, score] : rivals
  const inks = lines.map((line) => pen.ink(line, PLAIN, size))
  let base = pen.baseline(PLAIN, size, 1363, size)
  if (!below) pen.write(score, PLAIN, size, C.polvo, RIGHT - pen.width(score, PLAIN, size), base)
  lines.forEach((line, i) => {
    if (i) base += Math.ceil(lineStep(inks[i - 1], inks[i], size, size))
    pen.write(line, PLAIN, size, i < rivals.length ? C.cal : C.polvo, LEFT, base)
  })
}

export async function renderPlayerStoryJpeg(story: PlayerStory, fonts: StoryFonts): Promise<Blob> {
  const { canvas, pen } = await startStory(fonts, {
    styles: [ACCENT, TEXT],
    text: JSON.stringify(story),
    flag: story.flag,
    boardHeight: story.kind === "summary" ? 1010 : story.kind === "headToHead" ? 900 : 1150 + titleShift(story),
  })
  if (story.kind === "summary") drawSummary(pen, story)
  else if (story.kind === "headToHead") drawHeadToHead(pen, story)
  else drawTitle(pen, story)
  pen.write(SITE, LABEL(0.05), 36, C.gris, LEFT, pen.baseline(LABEL(0.05), 36, 1584, 36))
  return toJpeg(canvas)
}
