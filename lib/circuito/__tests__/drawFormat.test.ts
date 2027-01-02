import { describe, expect, it } from "vitest"
import { categoryRound } from "../categoryRound"
import { categoryStatus } from "../categoryStatus"
import { drawFormat } from "../drawFormat"
import { categoryOptions } from "../drawView"
import { buildTournamentLanding, type LandingEditionInput } from "../tournamentLanding"
import { buildZonePage, type ZoneBody } from "../zoneView"
import { circuitoRondas } from "@/lib/players/history/adapters/circuito"

const pair = (ids: string[]) => ids.flatMap((a, i) => ids.slice(i + 1).map((b) => [a, b] as const))

let position = 0
const match = (round_number: number, zone: "A" | "B" | null, a: string, b: string) => ({
  id: `m${position}`,
  bracket: "main" as const,
  round_number,
  position: 100 + position++,
  zone,
  participant_a_id: a,
  participant_b_id: b,
  winner_id: a as string | null,
  score: "6-1 6-1",
  is_walkover: false,
})

const zones = [
  ...pair(["a1", "a2", "a3", "a4"]).map(([a, b]) => match(1, "A", a, b)),
  ...pair(["b1", "b2", "b3", "b4"]).map(([a, b]) => match(1, "B", a, b)),
]
const played = [...zones, match(2, null, "a1", "b2"), match(2, null, "b1", "a2"), match(3, null, "a1", "b1")]

describe("drawFormat", () => {
  it("con draw_size manda la cantidad de inscriptos", () => {
    expect([3, 4, 5, 7, 8].map((n) => drawFormat(n, played))).toEqual([
      null,
      "round_robin_with_final",
      "round_robin_pure",
      "groups_then_knockout",
      "single_elimination",
    ])
  })

  it("sin draw_size reconoce las dos zonas con la final jugada", () => {
    expect(drawFormat(null, played)).toBe("groups_then_knockout")
  })

  it("sin draw_size no arriesga un formato si falta la final o no hay zonas", () => {
    expect(drawFormat(null, [])).toBeNull()
    expect(drawFormat(null, zones)).toBeNull()
    expect(drawFormat(null, played.map((m) => (m.round_number === 3 ? { ...m, winner_id: null } : m)))).toBeNull()
    expect(drawFormat(null, played.map((m) => ({ ...m, zone: null })))).toBeNull()
  })

  it("la ronda y el campeón salen de esos partidos", () => {
    expect(categoryRound({ year: 2025, drawSize: null, matches: played, tieChoices: [] }).kind).toBe("finished")
    expect(categoryStatus(null, played, { a1: { name: "Ana", seed: null } })).toEqual({ kind: "finished", champion: "Ana" })
  })
})

describe("dos zonas importadas, sin draw_size", () => {
  const category = {
    name: "Damas Primera",
    slug: "damas-primera-single",
    type: "single" as const,
    drawSize: null,
    shownNames: {},
    tieChoices: [],
    participants: [...new Set(zones.map((m) => m.participant_a_id).concat(zones.map((m) => m.participant_b_id)))].map((id) => ({
      id,
      seed: null,
      player_id: id,
      player_2_id: null,
      display_name: id.toUpperCase(),
    })),
    matches: played.map((m) => ({ ...m, scheduled_date: null, scheduled_time: null })),
  }
  const edition = { name: "Miami Open", month: 3, year: 2025, status: "finished" as const }

  it("la portada del torneo la lista con su campeona", () => {
    const landing = buildTournamentLanding({ ...edition, id: "e", slug: "circuito-2025-03" } as LandingEditionInput, [category])
    expect(landing.rows).toMatchObject([{ detail: "Dos zonas y final, 8 inscriptos", destination: "zonas" }])
    expect(landing.champions).toMatchObject([{ name: "A1", final: { opponent: "B1" }, linkText: "Ver zonas" }])
  })

  it("su página muestra las dos zonas, las semifinales y la final", () => {
    const page = buildZonePage(edition, category, { ...category, venues: null })
    expect(page.detail[1]).toBe("Dos zonas, semifinales y final, 8 inscriptos")
    const main = page.main as ZoneBody
    expect(main.zones.map((z) => z.rows.length)).toEqual([4, 4])
    expect(main.semifinals).toHaveLength(2)
    expect(main.final).not.toBeNull()
    expect(main.champion?.name).toBe("A1")
  })

  it("el selector la ofrece solo si se la reconoció", () => {
    const row = { ...category, draw_size: null }
    expect(categoryOptions([row], 2025)).toEqual([])
    expect(categoryOptions([row], 2025, new Set([row])).map((o) => o.slug)).toEqual([category.slug])
  })

  it("en el historial, a medias se sabe la zona pero no hay campeón", () => {
    const rondas = (matches: typeof played) => circuitoRondas(null, matches as never, category.participants as never)
    expect(rondas(played).campeonId).toBe("a1")
    expect(rondas(played).finalistaId).toBe("b1")
    expect(rondas(zones).campeonId).toBeNull()
    expect(rondas(zones).instancias.get(zones[0].id)).toMatchObject({ etiqueta: "Zona A" })
  })
})
