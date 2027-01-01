// Lo común a las historias de Instagram del Circuito (1080 × 1920) dibujadas en un <canvas>: el
// cronograma del día (components/admin/circuito/exportDayStory.ts) y las del jugador
// (exportPlayerStory.ts). Solo corre en el navegador.
//
// Identidad "Noche de finales". La paleta es fija: la imagen sale igual en modo claro u oscuro.

import { IG_FORMATS, loadImage } from "@/components/admin/circuito/exportBracketImage"
import { fitSize } from "@/lib/circuito/dayStoryLayout"
import { CLUB } from "@/lib/site"

export const C = {
  noche: "#0E1A13",
  tablero: "#1C3A2A",
  cal: "#EEF1EC",
  gris: "#A7B4AA",
  raya: "rgba(238, 241, 236, 0.2)",
  polvo: "#D4622A",
}

export const { width: W, height: H } = IG_FORMATS.story
/** Márgenes de los textos. */
export const LEFT = 64
export const RIGHT = W - LEFT

export const SITE = new URL(CLUB.url).host.replace(/^www\./, "").toUpperCase()

/** `style.fontFamily` de cada tipografía (lib/fonts/circuito.ts): el panel no tiene sus variables. */
export interface StoryFonts {
  text: string
  condensed: string
  accent: string
}

export type Style = { family: keyof StoryFonts; weight: number; spacing?: number }
export const TITLE = (spacing: number): Style => ({ family: "condensed", weight: 900, spacing })
export const LABEL = (spacing: number): Style => ({ family: "condensed", weight: 800, spacing })
export const ACCENT: Style = { family: "accent", weight: 500 }
export const TEXT: Style = { family: "text", weight: 400 }

const FALLBACK: StoryFonts = { text: "sans-serif", condensed: '"Arial Narrow", sans-serif', accent: "serif" }
// Solo la tipografía propia: next/font agrega una de reemplazo del sistema que puede no existir.
const ownFamily = (fonts: StoryFonts, family: keyof StoryFonts) => fonts[family].split(",")[0]
const cssFont = (fonts: StoryFonts, { family, weight }: Style, size: number) =>
  `${family === "accent" ? "italic " : ""}${weight} ${size}px ${ownFamily(fonts, family)}, ${FALLBACK[family]}`

/** La página puede no usar estas tipografías: hay que bajarlas antes de medir y dibujar. Lanza si alguna no está. */
async function loadFonts(fonts: StoryFonts, styles: readonly Style[], text: string) {
  const loaded = await Promise.all(
    styles.map(({ family, weight }) =>
      // Con el texto, baja también los caracteres menos comunes de algún nombre.
      document.fonts.load(`${family === "accent" ? "italic " : ""}${weight} 40px ${ownFamily(fonts, family)}`, text),
    ),
  )
  if (loaded.some((faces) => faces.length === 0)) throw new Error("Faltan las tipografías del Circuito.")
}

/** Un lienzo con un solo modo de escribir: el renglón mide `line` px de alto y empieza en `top`, como en CSS. */
export class Pen {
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

  rect(color: string, x: number, y: number, width: number, height: number) {
    this.ctx.fillStyle = color
    this.ctx.fillRect(x, y, width, height)
  }

  polygon(color: string, points: readonly (readonly [number, number])[]) {
    this.ctx.fillStyle = color
    this.ctx.beginPath()
    points.forEach(([x, y]) => this.ctx.lineTo(x, y))
    this.ctx.fill()
  }
}

/**
 * Un lienzo con el fondo, la marca y la franja de arriba. `boardHeight` es hasta dónde llega el verde
 * a la izquierda; `text`, todo lo que se va a escribir, para bajar sus letras.
 */
export async function startStory(
  fonts: StoryFonts,
  { styles, text, flag, boardHeight }: { styles: readonly Style[]; text: string; flag: string; boardHeight: number },
): Promise<{ canvas: HTMLCanvasElement; pen: Pen }> {
  const [logo] = await Promise.all([
    loadImage("/images/logopngcdp.png"),
    loadFonts(fonts, [...styles, TITLE(0), LABEL(0)], text + text.toUpperCase()),
  ])
  if (!logo) throw new Error("No se pudo cargar el logo del Circuito.")

  const canvas = document.createElement("canvas")
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext("2d")
  if (!ctx) throw new Error("El navegador no permite dibujar la imagen.")
  const pen = new Pen(ctx, fonts)

  pen.rect(C.noche, 0, 0, W, H)
  pen.polygon(C.tablero, [[0, 0], [W, 0], [W, boardHeight - 150], [0, boardHeight]])

  // Marca, en la franja que tapa Instagram: no es información de la imagen.
  const brand = TITLE(0.01)
  pen.polygon(C.cal, [[LEFT, 92], [LEFT + 120, 92], [LEFT + 104, 196], [LEFT, 196]])
  ctx.drawImage(logo, LEFT + 6, 98, 92, 92)
  pen.write("EL CIRCUITO DEL PARQUE", brand, 44, C.cal, 206, pen.baseline(brand, 44, 122, 44))

  const name = flag.toUpperCase()
  const size = fitSize((s) => pen.width(name, brand, s), W - LEFT - 84, 50)
  const end = LEFT + pen.width(name, brand, size) + 84
  pen.polygon(C.polvo, [[0, 250], [end, 250], [end - 40, 328], [0, 328]])
  pen.write(name, brand, size, C.noche, LEFT, pen.baseline(brand, size, 267, 50))
  return { canvas, pen }
}
