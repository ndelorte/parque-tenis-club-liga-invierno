import { describe, expect, it } from "vitest"
import type { StoryMatch } from "../dayStory"
import { fitSize, layoutStory, LIST, MIN_NAME_SIZE, NAME_INK, NAME_LINE, ROW_LINE, shareHeight, type Measure, type StoryRow } from "../dayStoryLayout"

// Anchos parecidos a los reales: la condensada es angosta.
const EM = { name: 0.4, seed: 0.38, accent: 0.5, hour: 0.42, venue: 0.42, text: 0.5 }
const measure: Measure = (text, font, size) => text.length * EM[font] * size

const match = (a: string, b: string, over: Partial<StoryMatch> = {}): StoryMatch => ({
  time: "10:00", venue: { name: "Parque Tenis", other: false }, category: "Single Caballeros Segunda", round: "Cuartos",
  sides: [{ name: a, seed: null }, { name: b, seed: null }], ...over,
})
const many = (n: number, make: (i: number) => StoryMatch = () => match("Salas Martin", "Rivas Juan")) => Array.from({ length: n }, (_, i) => make(i))
const LONG = "De La Santísima / Fernandez Prieto"

const lineWidth = ({ runs, size }: StoryRow["names"][number]) =>
  runs.reduce((sum, r) => sum + r.before * size + measure(r.text, r.font, size * r.scale), 0)

/** Nada se sale del ancho ni del alto de su renglón, y la lista termina antes de lo que tapa Instagram. */
function expectInside(rows: StoryRow[]) {
  rows.forEach((row, i) => {
    for (const line of row.names) expect(lineWidth(line)).toBeLessThanOrEqual(LIST.right - LIST.x + 0.01)
    if (row.hour) expect(row.hour.lines.length * row.hour.size * 0.95).toBeLessThan(row.height)
    const content = row.names.reduce((sum, l) => sum + l.size * NAME_LINE, 0) + row.gap + row.detail.height
    expect(content).toBeLessThan(row.height)
    expect(row.top).toBeCloseTo(i ? rows[i - 1].top + rows[i - 1].height : LIST.top)
  })
  const last = rows.at(-1)!
  expect(last.top + last.height).toBeLessThanOrEqual(LIST.bottom + 0.01)
}
/** Lugar que queda, en px, entre la línea de arriba y la tilde de una mayúscula, y entre una "g" y los datos (como en drawRow). */
function inkRoom({ top, height, names, drop, gap, detail }: StoryRow) {
  const total = names.reduce((sum, l) => sum + l.size * NAME_LINE, 0)
  const start = top + ROW_LINE + (height - ROW_LINE - total - gap - detail.height) / 2
  const [first, last] = [names[0].size, names[names.length - 1].size]
  const base = (size: number, y: number) => Math.floor(y + drop + size * NAME_INK.base)
  return {
    above: base(first, start) - first * NAME_INK.up - (Math.round(top) + ROW_LINE),
    below: start + total + gap - (base(last, start + total - last * NAME_LINE) + last * NAME_INK.down),
  }
}
const text = (row: StoryRow) => row.names.map((l) => l.runs.map((r) => r.text).join("")).join("|")

describe("layoutStory", () => {
  it("con 4 o menos, un nombre por renglón; con más, el cruce en uno", () => {
    const [few] = layoutStory(many(4), measure)
    expect(text(few)).toBe("Salas Martin|Rivas Juan")
    expect(few.names[0].size).toBe(74)
    const [normal] = layoutStory(many(5), measure)
    expect(text(normal)).toBe("Salas MartinvsRivas Juan")
    expect(normal.names[0].size).toBe(60)
  })

  it("el preclasificado va entre paréntesis", () => {
    const seeded = match("Salas Martin", "Rivas Juan", { sides: [{ name: "Salas Martin", seed: 6 }, { name: "Rivas Juan", seed: null }] })
    const [row] = layoutStory(many(5, () => seeded), measure)
    expect(text(row)).toBe("Salas Martin (6)vsRivas Juan")
  })

  it("un cruce largo se achica hasta 40 px y, si no entra, va en dos renglones con el nombre entero", () => {
    const smaller = layoutStory(many(5, () => match("Dominguez Santiago Luis", "Ferreyra Matias")), measure)[0]
    expect(smaller.names).toHaveLength(1)
    expect(smaller.names[0].size).toBeLessThan(60)
    expect(smaller.names[0].size).toBeGreaterThanOrEqual(MIN_NAME_SIZE)
    const split = layoutStory(many(5, (i) => (i ? match("Ana", "Eva") : match(LONG, LONG))), measure)
    expect(text(split[0])).toBe(`${LONG}|${LONG}`)
    expect(split[0].names[0].size).toBe(MIN_NAME_SIZE)
    expectInside(split)
  })

  it.each([1, 4, 5, 7, 8])("%i partidos: entra todo, también si todos los nombres son larguísimos", (n) => {
    expectInside(layoutStory(many(n), measure))
    expectInside(layoutStory(many(n, () => match(LONG, LONG, { round: "Repechaje, semifinal" })), measure))
    expectInside(layoutStory(many(n, () => match(LONG.repeat(3), "Ana", { venue: { name: "Sede de nombre larguísimo ".repeat(3), other: true } })), measure))
  })

  it("con 8 partidos los nombres van a 60 px, como en el boceto", () => {
    const rows = layoutStory(many(8), measure)
    expect(rows.every((r) => r.names.length === 1 && r.names[0].size === 60 && r.detail.textSize === 27)).toBe(true)
    expectInside(rows)
  })

  it.each([1, 2, 3, 4, 5, 6, 7, 8])("8 partidos, %i en dos renglones: ningún nombre baja de 40 px ni se pisa nada", (split) => {
    const rows = layoutStory(many(8, (i) => (i < split ? match(LONG, LONG, { time: null }) : match("Ana", "Eva", { time: `${9 + i}:00` }))), measure)
    for (const row of rows) for (const line of row.names) expect(line.size).toBeGreaterThanOrEqual(MIN_NAME_SIZE)
    expect(rows.filter((r) => r.names.length === 2)).toHaveLength(split)
    // Primero ceden los nombres de un renglón; los datos, recién cuando no alcanza.
    expect(rows[0].detail.scale === 1).toBe(split <= 4)
    expectInside(rows)
  })

  it.each([1, 2, 3, 4, 5, 6, 7, 8])("%i partidos con tildes en mayúscula: no pisan la línea de arriba ni la \"g\" pisa la sede", (n) => {
    const short = () => match("Ángel Ñíguez", "Júñiga Óscar")
    const long = () => match("Ángeles Goyeneche / Ñíguez Paz", "Óscar Yrigoyen / Ávila Prieto")
    for (let split = 0; split <= n; split++) {
      for (const row of layoutStory(many(n, (i) => (i < split ? long() : short())), measure)) {
        expect(inkRoom(row).above).toBeGreaterThan(0)
        expect(inkRoom(row).below).toBeGreaterThan(0)
      }
    }
  })

  it("los nombres bajan solo cuando el renglón está justo", () => {
    expect(layoutStory(many(8), measure)[0].drop).toBeGreaterThan(3)
    expect(layoutStory(many(5), measure)[0].drop).toBe(0)
  })

  it("los datos largos se achican junto con la etiqueta de la sede; sin sede no se reserva lugar", () => {
    const detail = (over: Partial<StoryMatch>) => layoutStory(many(5, () => match("Ana", "Eva", over)), measure)[0].detail
    expect(detail({})).toMatchObject({ text: "Single Caballeros Segunda · Cuartos", textSize: 27, scale: 1 })
    const long = { category: "Single Caballeros +50 Intermedia", round: "Repechaje, semifinal" }
    expect(detail(long).textSize).toBeLessThan(27)
    expect(detail({ ...long, venue: null }).textSize).toBeGreaterThan(detail(long).textSize)
  })

  it("la hora va solo en el primero de los que la comparten; sin hora no se inventa una", () => {
    const times = ["9:00", "9:00", "10:30", null, null]
    const rows = layoutStory(many(5, (i) => match("Ana", "Eva", { time: times[i] })), measure)
    expect(rows.map((r) => r.hour?.lines.join(" ") ?? "")).toEqual(["9:00", "", "10:30", "Hora a confirmar", ""])
  })
})

it("shareHeight: iguales, más alto el que lo necesita, o cada uno lo justo", () => {
  expect(shareHeight([10, 10], 100, 40)).toEqual([40, 40])
  expect(shareHeight([60, 10, 10], 100, 90)).toEqual([60, 20, 20])
  expect(shareHeight([70, 30], 100, 90)).toEqual([70, 30])
})

it("fitSize siempre devuelve un tamaño que entra", () => {
  expect(fitSize((s) => s * 10, 500, 74)).toBe(50)
  expect(fitSize((s) => s, 500, 74)).toBe(74)
})
