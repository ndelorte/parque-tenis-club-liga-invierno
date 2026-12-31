// Ancho estimado de un texto en la tipografía de los títulos del Circuito
// (Sofia Sans Extra Condensed 900, en mayúsculas), en em. Con ese dato el CSS
// calcula un tamaño que entra en su caja para cualquier nombre, sin medir en el
// navegador y sin salto al cargar. Presentación pura, sin reglas deportivas.

// Avance de cada letra en milésimas de em, medido sobre la tipografía. La de
// peso 800 es apenas más angosta: el valor le queda un poco holgado.
const ADVANCE: Record<string, number> = {
  A: 463, B: 440, C: 468, D: 469, E: 395, F: 389, G: 473, H: 480, I: 216, J: 216, K: 462, L: 361, M: 582, N: 481,
  O: 472, P: 421, Q: 472, R: 452, S: 408, T: 404, U: 472, V: 464, W: 645, X: 446, Y: 446, Z: 404,
  "0": 439, "1": 383, "2": 398, "3": 411, "4": 455, "5": 417, "6": 438, "7": 409, "8": 442, "9": 437,
  " ": 126, ".": 247, "-": 343, "+": 420, "/": 331, "&": 473, "'": 187, "(": 260, ")": 260,
}
const UNKNOWN = 480

export function displayWidthEm(text: string): number {
  const letters = text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase()
  const total = [...letters].reduce((sum, letter) => sum + (ADVANCE[letter] ?? UNKNOWN), 0)
  return Math.round(total) / 1000
}

/**
 * Lo más angosta que puede ser una caja para que el texto entre en dos renglones,
 * en em: el mejor corte entre palabras, que no siempre cae cerca de la mitad.
 */
export function twoLinesWidthEm(text: string): number {
  return Math.max(...balancedLines(text).map(displayWidthEm))
}

/** Los dos renglones más parejos: "Americano de dobles" → ["Americano", "de dobles"]. */
export function balancedLines(text: string): [string] | [string, string] {
  const words = text.trim().split(/\s+/)
  if (words.length === 1) return [words[0]]
  const cuts = words
    .slice(1)
    .map((_, i): [string, string] => [words.slice(0, i + 1).join(" "), words.slice(i + 1).join(" ")])
  const width = (lines: string[]) => Math.max(...lines.map(displayWidthEm))
  return cuts.reduce((best, lines) => (width(lines) < width(best) ? lines : best))
}

// "Belgrado Open" → ["Belgrado", "Open"]: la última palabra va en el segundo
// renglón. Un nombre de una sola palabra queda en uno.
export function titleLines(name: string): [string] | [string, string] {
  const words = name.trim().split(/\s+/)
  const last = words.length > 1 ? words.pop()! : null
  return last ? [words.join(" "), last] : [words[0]]
}

// "Semifinales" → ["Semi", "finales"]; "Cuartos de final" → ["Cuartos", "de final"].
export function roundLines(label: string): [string] | [string, string] {
  if (label === "Semifinales") return ["Semi", "finales"]
  const suffix = " de final"
  return label.endsWith(suffix) ? [label.slice(0, -suffix.length), suffix.trim()] : [label]
}

// Ancho máximo de un renglón en la bandera común de las láminas, en em. La
// referencia es "finales" (2,713), que tiene que entrar.
const FLAG_MAX_EM = 2.75

/** ¿Algún renglón necesita la bandera larga? */
export function needsLongFlag(lines: readonly string[]): boolean {
  return lines.some((line) => displayWidthEm(line) > FLAG_MAX_EM)
}

// Sangría del segundo renglón en la primera pantalla de escritorio, en em.
export const TITLE_INDENT = 1.02

// Hasta este ancho el título deja libre, a la izquierda del segundo renglón, la
// columna con los datos del torneo. Más ancho, los datos van debajo.
const MAX_WIDTH_BESIDE_DATA = 4.2

export interface TitleLayout {
  lines: [string] | [string, string]
  wideEm: number // ancho con el segundo renglón corrido (escritorio)
  narrowEm: number // ancho con los renglones alineados (celular)
  dataBelow: boolean
}

export function titleLayout(name: string): TitleLayout {
  const lines = titleLines(name)
  const [first, second] = lines.map(displayWidthEm)
  const wideEm = second === undefined ? first : Math.max(first, TITLE_INDENT + second)
  return {
    lines,
    wideEm,
    narrowEm: Math.max(first, second ?? 0),
    dataBelow: lines.length === 1 || wideEm > MAX_WIDTH_BESIDE_DATA,
  }
}
