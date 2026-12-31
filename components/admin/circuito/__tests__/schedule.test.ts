import { createElement, type ReactElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, expect, it, vi } from "vitest"
import { MIGRATION_034_MESSAGE } from "@/lib/circuito/pendingMigrations"
import { DEFAULT_VENUE, venueList } from "@/lib/circuito/venues"

const read = vi.hoisted(() => ({ venues: vi.fn(), counts: vi.fn() }))
vi.mock("@/app/actions/circuito", () => ({}))
vi.mock("@/lib/data/circuito/venues", () => ({ getVenues: read.venues, getVenueCounts: read.counts }))

import { ScheduleSection } from "../ScheduleSection"
import { VenueCounts } from "../VenueCounts"

const DUCILO = { id: "ducilo", name: "Ducilo", address: "Calle 151 esquina 5, Berazategui", mapUrl: "https://share.google/x" }
const venues = venueList([DUCILO])
const group = {
  label: "Final",
  matches: [{ id: "m", title: "Por definir vs Por definir", played: false, freePass: false, saved: { date: "", time: "", venueId: DEFAULT_VENUE.id } }],
}
const section = (props: Partial<Parameters<typeof ScheduleSection>[0]> = {}) =>
  renderToStaticMarkup(
    createElement(ScheduleSection, {
      groups: [group],
      venues: { venues, migrationMessage: null },
      editionSlug: "e",
      categorySlug: "c",
      ...props,
    }),
  )
const counts = async (tournament: "monthly" | "master" = "monthly") =>
  renderToStaticMarkup((await VenueCounts({ tournament, categoryIds: ["c"] })) as ReactElement)

beforeEach(() => {
  read.venues.mockResolvedValue({ venues, migrationMessage: null })
  read.counts.mockResolvedValue([{ venue: venues[0], matches: 7 }, { venue: venues[1], matches: 3 }])
})

it("la final sin rivales se puede programar en cualquier sede (H2, H3)", () => {
  const html = section()
  expect(html).toContain("Por definir vs Por definir")
  expect(html).toContain("Ducilo</option>")
  expect(html).not.toContain('role="alert"')
})

it("sin la migración 034 avisa y deja cargar día y hora; si falla la lectura, no ofrece cargar", () => {
  const missing = section({ venues: { venues: venueList([]), migrationMessage: MIGRATION_034_MESSAGE } })
  expect(missing).toContain(MIGRATION_034_MESSAGE)
  expect(missing).toContain('type="date"')
  const failed = section({ venues: null })
  expect(failed).toContain("No se pudieron leer las sedes")
  expect(failed).not.toContain('type="date"')
})

it("un pase libre con algo cargado se ve marcado, y no cuenta como partido con día (H2)", () => {
  const saved = { date: "2027-02-05", time: "18:00", venueId: DEFAULT_VENUE.id }
  const freePass = { id: "p", title: "Ana vs Por definir", played: false, freePass: true, saved }
  const html = section({ groups: [{ ...group, matches: [...group.matches, freePass] }] })
  expect(html).toContain("Pase libre, no se juega")
  expect(html).toMatch(/0 de 1 con día.*1 pase libre con algo cargado/)
})

it("la cuenta por sede dice qué cuenta (H4)", async () => {
  const monthly = await counts()
  expect(monthly).toMatch(/Parque Tenis.*>7<.*Ducilo.*>3</)
  expect(monthly).toContain("No cuenta los pases libres")
  expect(await counts("master")).toContain("zonas, semifinales y final")
  read.counts.mockRejectedValue(new Error("x"))
  expect(await counts()).toContain("No se pudieron contar los partidos")
})
