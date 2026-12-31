// Dibuja la historia de Instagram con los partidos de un día (H9) en un <canvas> y la
// devuelve como JPEG. Solo corre en el navegador (panel).
//
// Diseño: bocetos/d5-cronograma, con la identidad "Noche de finales". La paleta es fija:
// la imagen sale igual con el panel en modo claro u oscuro. Qué partidos van sale de
// lib/circuito/dayStory.ts y los tamaños de lib/circuito/dayStoryLayout.ts.

import { storyDayLabel, type StoryMatch } from "@/lib/circuito/dayStory"
import { fitSize, layoutStory, LIST, NAME_LINE, ROW_LINE, VENUE, type StoryFont, type StoryRow } from "@/lib/circuito/dayStoryLayout"
import { CLUB } from "@/lib/site"
import { IG_FORMATS, loadImage, toJpeg } from "./exportBracketImage"

const C = {
  noche: "#0E1A13",
  tablero: "#1C3A2A",
  cal: "#EEF1EC",
  gris: "#A7B4AA",
  raya: "rgba(238, 241, 236, 0.2)",
  polvo: "#D4622A",
}

/** `style.fontFamily` de cada tipografía (lib/fonts/circuito.ts): el panel no tiene sus variables. */
export interface StoryFonts {
  text: string
  condensed: string
  accent: string
}

type Style = { family: keyof StoryFonts; weight: number; spacing?: number }
const ROW_STYLES: Record<StoryFont, Style> = {
  name: { family: "condensed", weight: 800, spacing: 0.005 },
  seed: { family: "condensed", weight: 500, spacing: 0.005 },
  accent: { family: "accent", weight: 500 },
  hour: { family: "condensed", weight: 900, spacing: -0.005 },
  venue: { family: "condensed", weight: 800, spacing: 0.04 },
  text: { family: "text", weight: 400 },
}
const TITLE = (spacing: number): Style => ({ family: "condensed", weight: 900, spacing })
const LABEL = (spacing: number): Style => ({ family: "condensed", weight: 800, spacing })
const ACCENT = ROW_STYLES.accent

const FALLBACK: StoryFonts = { text: "sans-serif", condensed: '"Arial Narrow", sans-serif', accent: "serif" }
// Solo la tipografía propia: next/font agrega una de reemplazo del sistema que puede no existir.
const ownFamily = (fonts: StoryFonts, family: keyof StoryFonts) => fonts[family].split(",")[0]
const cssFont = (fonts: StoryFonts, { family, weight }: Style, size: number) =>
  `${family === "accent" ? "italic " : ""}${weight} ${size}px ${ownFamily(fonts, family)}, ${FALLBACK[family]}`

/** El panel no usa estas tipografías: hay que bajarlas antes de medir y dibujar. Lanza si alguna no está. */
async function loadFonts(fonts: StoryFonts, text: string) {
  const styles = [...Object.values(ROW_STYLES), TITLE(0), LABEL(0)]
  const loaded = await Promise.all(
    styles.map(({ family, weight }) =>
      // Con el texto, baja también los caracteres menos comunes de algún nombre.
      document.fonts.load(`${family === "accent" ? "italic " : ""}${weight} 40px ${ownFamily(fonts, family)}`, text),
    ),
  )
  if (loaded.some((faces) => faces.length === 0)) throw new Error("Faltan las tipografías del Circuito.")
}

/** Un lienzo con un solo modo de escribir: el renglón mide `line` px de alto y empieza en `top`, como en CSS. */
class Pen {
  constructor(
    readonly ctx: CanvasRenderingContext2D,
    private readonly fonts: StoryFonts,
  ) {
    ctx.textBaseline = "alphabetic"
    ctx.textAlign = "left"
  }

  private use(style: Style, size: number) {
    this.ctx.font = cssFont(this.fonts, style, size)
    // Los navegadores que no lo tienen lo ignoran, al medir y al dibujar.
    this.ctx.letterSpacing = `${(style.spacing ?? 0) * size}px`
  }

  width(text: string, style: Style, size: number): number {
    this.use(style, size)
    return this.ctx.measureText(text).width
  }

  /** Cuánto sube y baja lo dibujado, desde la base. */
  ink(text: string, style: Style, size: number): { up: number; down: number } {
    this.use(style, size)
    const { actualBoundingBoxAscent: up, actualBoundingBoxDescent: down } = this.ctx.measureText(text)
    return { up, down }
  }

  baseline(style: Style, size: number, top: number, line: number): number {
    this.use(style, size)
    const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = this.ctx.measureText("H")
    return Math.floor(top + (line - up - down) / 2 + up)
  }

  /** Escribe con la base en `y` y devuelve dónde termina. */
  write(text: string, style: Style, size: number, color: string, x: number, y: number): number {
    this.use(style, size)
    this.ctx.fillStyle = color
    this.ctx.fillText(text, x, y)
    return x + this.ctx.measureText(text).width
  }

  polygon(color: string, points: readonly (readonly [number, number])[]) {
    this.ctx.fillStyle = color
    this.ctx.beginPath()
    points.forEach(([x, y]) => this.ctx.lineTo(x, y))
    this.ctx.fill()
  }
}

const LEFT = LIST.hourX
const RIGHT = LIST.right

interface StoryHeader {
  tournament: string
  date: string // "AAAA-MM-DD"
  page: number // desde 1
  pages: number
}

function drawHeader(pen: Pen, logo: HTMLImageElement, { tournament, date, page, pages }: StoryHeader, W: number) {
  pen.polygon(C.tablero, [[0, 0], [W, 0], [W, 620], [0, 770]])

  // Marca, en la franja que tapa Instagram: no es información del día.
  pen.polygon(C.cal, [[LEFT, 92], [LEFT + 120, 92], [LEFT + 104, 196], [LEFT, 196]])
  pen.ctx.drawImage(logo, LEFT + 6, 98, 92, 92)
  pen.write("EL CIRCUITO DEL PARQUE", TITLE(0.01), 44, C.cal, 206, pen.baseline(TITLE(0.01), 44, 122, 44))

  const name = tournament.toUpperCase()
  const nameStyle = TITLE(0.01)
  const nameSize = fitSize((s) => pen.width(name, nameStyle, s), W - LEFT - 84, 50)
  const bandEnd = LEFT + pen.width(name, nameStyle, nameSize) + 84
  pen.polygon(C.polvo, [[0, 250], [bandEnd, 250], [bandEnd - 40, 328], [0, 328]])
  pen.write(name, nameStyle, nameSize, C.noche, LEFT, pen.baseline(nameStyle, nameSize, 267, 50))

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

function drawRow(pen: Pen, { top, height, hour, names, drop, gap, detail }: StoryRow, W: number) {
  pen.ctx.fillStyle = C.raya
  pen.ctx.fillRect(0, Math.round(top), W, ROW_LINE)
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
      pen.ctx.fillStyle = C.polvo
      pen.ctx.fillRect(x, y, width, detail.height)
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
  const { width: W, height: H } = IG_FORMATS.story
  const site = new URL(CLUB.url).host.replace(/^www\./, "").toUpperCase()
  const words = JSON.stringify([header, matches])
  const [logo] = await Promise.all([loadImage("/images/logopngcdp.png"), loadFonts(fonts, words + words.toUpperCase())])
  if (!logo) throw new Error("No se pudo cargar el logo del Circuito.")

  const canvas = document.createElement("canvas")
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext("2d")
  if (!ctx) throw new Error("El navegador no permite dibujar la imagen.")
  const pen = new Pen(ctx, fonts)

  ctx.fillStyle = C.noche
  ctx.fillRect(0, 0, W, H)
  drawHeader(pen, logo, header, W)

  const rows = layoutStory(matches, (text, font, size) => pen.width(text, ROW_STYLES[font], size))
  rows.forEach((row) => drawRow(pen, row, W))
  const last = rows[rows.length - 1]
  ctx.fillStyle = C.raya
  ctx.fillRect(0, Math.round(last.top + last.height) - ROW_LINE, W, ROW_LINE)

  const footer = pen.baseline(LABEL(0.04), 34, 1690, 34)
  pen.write(site, LABEL(0.04), 34, C.cal, LEFT, footer)
  const note = "CUADROS Y RESULTADOS"
  pen.write(note, LABEL(0.04), 34, C.gris, RIGHT - pen.width(note, LABEL(0.04), 34), footer)
  return toJpeg(canvas)
}
