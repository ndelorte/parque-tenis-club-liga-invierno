import type { ReactElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

// next/font solo existe compilado por Next.
vi.mock("@/lib/fonts/circuito", () => ({ circuitoFontFamilies: { text: "a", condensed: "b", accent: "c" } }))

import type { StoryDay } from "@/lib/circuito/dayStory"
import type { DayStoryRead } from "@/lib/data/circuito/dayStory"
import { DayStorySection } from "../DayStorySection"

const side = { name: "Ana", seed: null }
const day = (date: string, count: number, played = 0, openSlots = 0): StoryDay => ({
  date,
  played,
  unconfirmed: { open_slot: openSlots, to_confirm: 0 },
  matches: Array.from({ length: count }, () => ({ time: "9:00", venue: null, category: "Single Damas", round: "Final", sides: [side, side] })),
})
const render = async (load: () => Promise<DayStoryRead>) =>
  renderToStaticMarkup((await DayStorySection({ edition: { name: "Argentina Open", slug: "argentina-open" }, load })) as ReactElement)
const withDays = (days: StoryDay[], venuesKnown = true) => render(async () => ({ days, venuesKnown }))

beforeEach(() => vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-02-07T02:00:00Z") })) // 6 de febrero, 23 h en Argentina
afterEach(() => vi.useRealTimers())

it("ofrece los días, elige el de hoy en Argentina y dice cuántos partidos e imágenes salen", async () => {
  const html = await withDays([day("2027-02-05", 1), day("2027-02-06", 13, 2, 3), day("2027-02-07", 3), day("2027-02-08", 0, 0, 1)])
  expect(html.match(/<option/g)).toHaveLength(3)
  expect(html).toMatch(/<option value="2027-02-06" selected="">Sábado 6 de febrero/)
  expect(html).toContain("13 partidos en 2 imágenes.")
  expect(html).toContain("No salen, ya jugados o con W.O.: 2.")
  expect(html).toContain("No salen, sin confirmar: 3 (3 con un rival sin definir).")
  expect(html).toContain("Sin partidos confirmados todavía: Lunes 8 de febrero.")
  expect(html).toMatch(/Descargar 1 de 2<span class="sr-only">, Sábado 6 de febrero<\/span>/)
  expect(html).toContain("Descargar 2 de 2")
  expect(html).toContain('role="status"')
  expect(html).not.toContain('role="alert"')
})

it("sin partidos con día no hay nada para descargar", async () => {
  const html = await withDays([])
  expect(html).toContain("No hay partidos por jugar con el día cargado")
  expect(html).not.toContain("<button")
})

it("con partidos cargados pero ninguno confirmado, explica por qué no hay historia", async () => {
  const html = await withDays([day("2027-02-06", 0, 0, 2), day("2027-02-07", 0, 1, 1)])
  expect(html).toContain("No hay partidos confirmados para armar la historia")
  expect(html).toContain("sin confirmar: 3 (3 con un rival sin definir)")
  expect(html).not.toContain("<button")
})

it("avisa si no se pudieron leer los partidos, o las sedes (la historia se puede bajar igual)", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {})
  const failed = await render(() => Promise.reject(new Error("x")))
  expect(failed).toContain("No se pudieron leer los partidos")
  expect(failed).not.toContain("<button")
  log.mockRestore()
  const noVenues = await withDays([day("2027-02-06", 1)], false)
  expect(noVenues).toContain("La historia sale sin la sede")
  expect(noVenues).toContain("Descargar historia")
})
