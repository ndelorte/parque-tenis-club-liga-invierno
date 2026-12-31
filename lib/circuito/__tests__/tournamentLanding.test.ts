import { describe, expect, it } from "vitest"
import type { FeaturedMatchRow } from "../featuredMatches"
import { CIRCUITO_CATEGORIES_2027 } from "../fixedCategories"
import { TO_CONFIRM_NAME } from "../toConfirm"
import {
  aboutLinks,
  aboutText,
  buildSeasonLine,
  buildTournamentLanding,
  categoryFullName,
  openRegistration,
  rankingAccessText,
  seasonSummary,
  shownSeed,
  type LandingCategoryInput,
  type LandingEditionInput,
} from "../tournamentLanding"
import { venueList } from "../venues"
import type { DrawInput } from "@/lib/fixtures/circuitoDraw"
import { drawCategory } from "./drawCategory"

const edition = (over: Partial<LandingEditionInput> = {}): LandingEditionInput => ({
  id: "e6",
  slug: "junio",
  name: "Halle Open",
  month: 6,
  year: 2027,
  status: "active",
  ...over,
})

const VENUES = venueList([{ id: "ducilo", name: "Ducilo", address: "Calle 151 esquina 5", mapUrl: "https://mapa.test/ducilo" }])

const base = (slug: string) => CIRCUITO_CATEGORIES_2027.find((c) => c.slug === slug)!

function category(slug: string, size: number, round: number, played: number, zoneTie?: DrawInput["zoneTie"]): LandingCategoryInput {
  return { ...base(slug), drawSize: size, shownNames: {}, ...drawCategory(size, round, played, { zoneTie, key: slug }) }
}

const PRIMERA = "caballeros-primera-single"
const INTERMEDIA = "caballeros-intermedia-single"
const SEGUNDA = "caballeros-segunda-single"
const DOBLES = "caballeros-primera-dobles"
const ALL_PLAYED = 99
const finished = (slug: string, size = 8) => category(slug, size, ALL_PLAYED, 0)
const mainFinal = (c: LandingCategoryInput) =>
  c.matches.filter((m) => m.bracket === "main").reduce((a, b) => (b.round_number > a.round_number ? b : a))
const withFinal = (c: LandingCategoryInput, patch: Partial<FeaturedMatchRow>): LandingCategoryInput => {
  const final = mainFinal(c)
  return { ...c, matches: c.matches.map((m) => (m === final ? { ...m, ...patch } : m)) }
}

describe("categoryFullName y shownSeed", () => {
  it("nombre completo, sin repetir Doble en mixto", () => {
    expect(categoryFullName(base(SEGUNDA))).toBe("Single Caballeros Segunda")
    expect(categoryFullName(base(DOBLES))).toBe("Doble Caballeros Primera")
    expect(categoryFullName(base("mixto-intermedia-dobles"))).toBe("Doble Mixto Intermedia")
  })

  it("solo los primeros 8 preclasificados llevan número", () => {
    expect([1, 8, 9, 0, null].map(shownSeed)).toEqual([1, 8, null, null, null])
  })
})

describe("buildTournamentLanding: torneo en juego", () => {
  it("datos del título y categorías listadas: solo las que tienen un cuadro válido, en su orden", () => {
    const landing = buildTournamentLanding(edition(), [
      category(SEGUNDA, 8, 1, 2),
      { ...base(INTERMEDIA), drawSize: null, shownNames: {}, participants: [], matches: [], tieChoices: [] },
      { ...base(DOBLES), drawSize: 3, shownNames: {}, participants: [], matches: [], tieChoices: [] },
      category(PRIMERA, 5, 1, 2),
    ])
    expect(landing).toMatchObject({ status: "active", statusText: "En juego", compact: false, champions: [] })
    expect(landing.facts).toEqual(["Torneo 6 de 12", "Junio 2027", "2 categorías"])
    expect(landing.summary).toBe("Halle Open: en qué ronda está cada categoría.")
    expect(landing.rows.map((r) => [r.name, r.detail, r.round.label, r.destination, r.highlighted])).toEqual([
      ["Single Caballeros Primera", "Todos contra todos, 5 inscriptos", "Zonas", "zonas", false],
      ["Single Caballeros Segunda", "Cuadro de 8, 8 inscriptos", "Cuartos de final", "cuadro", true],
    ])
  })

  it("con cuadro definido y sin partidos: sin sortear", () => {
    const [row] = buildTournamentLanding(edition({ status: "upcoming" }), [
      { ...category(PRIMERA, 8, 1, 0), matches: [] },
    ]).rows
    expect(row.round.label).toBe("Sin sortear")
  })

  it("sin categorías no informa cantidad", () => {
    const landing = buildTournamentLanding(edition({ status: "upcoming" }), [])
    expect(landing.facts).toEqual(["Torneo 6 de 12", "Junio 2027"])
    expect(landing).toMatchObject({ statusText: "Por jugarse", rows: [], featured: [], champions: [] })
  })

  it("7 o más: compacta y con el conteo por ronda, de la más avanzada a la menos", () => {
    const landing = buildTournamentLanding(edition(), [
      category(PRIMERA, 8, 3, 0),
      category(INTERMEDIA, 8, 2, 0),
      category(SEGUNDA, 8, 2, 0),
      category("caballeros-tercera-single", 8, 1, 0),
      category("damas-primera-single", 6, 1, 1),
      finished("damas-segunda-single"),
      { ...category(DOBLES, 8, 1, 0), matches: [] },
    ])
    expect(landing.compact).toBe(true)
    expect(landing.summary).toBe(
      "Halle Open: 1 categoría en la final, 2 en semifinales, 1 en cuartos, 1 en zonas, 1 sin sortear y 1 finalizada.",
    )
  })
})

describe("buildTournamentLanding: destacados", () => {
  it("una lámina por partido, con ronda, preclasificados y link", () => {
    const [first] = buildTournamentLanding(edition(), [category(SEGUNDA, 16, 3, 0)]).featured
    expect(first).toMatchObject({
      label: "Semifinales",
      categoryText: "Single Caballeros Segunda",
      categorySlug: SEGUNDA,
      linkText: "Cuadro de 16",
      isDoubles: false,
    })
    expect(first.sides.every((s) => s.known && s.name.startsWith("Jugador"))).toBe(true)
  })

  it("lado vacío: Por definir. A confirmar: con ese texto, marcado como pendiente", () => {
    const c = category(PRIMERA, 8, 2, 1)
    const semi = c.matches.find((m) => m.bracket === "main" && m.round_number === 2 && !m.winner_id)!
    const participants = c.participants.map((p) =>
      p.id === semi.participant_a_id ? { ...p, player_id: null, display_name: TO_CONFIRM_NAME } : p,
    )
    const sides = buildTournamentLanding(edition(), [{ ...c, participants }]).featured.flatMap((f) => f.sides)
    expect(sides).toContainEqual({ name: "Por definir", seed: null, known: false })
    expect(sides.find((s) => s.name === TO_CONFIRM_NAME)?.known).toBe(false)
  })

  it("dobles: los nombres que recibe (apellidos)", () => {
    const c = category(DOBLES, 8, 3, 0)
    const shownNames = Object.fromEntries(c.participants.map((p) => [p.id, `Apellidos ${p.seed}`]))
    const [final] = buildTournamentLanding(edition(), [{ ...c, shownNames }]).featured
    expect(final.isDoubles).toBe(true)
    expect(final.sides.every((s) => s.name.startsWith("Apellidos"))).toBe(true)
  })

  it("día, hora y sede del que está programado, sin cambiar cuáles son ni su orden", () => {
    const c = category(PRIMERA, 8, 2, 0)
    const before = buildTournamentLanding(edition(), [c], VENUES).featured
    expect(before.map((f) => f.schedule)).toEqual([null, null])
    const matches = c.matches.map((m) => {
      if (m.id === before[0].id) return { ...m, scheduled_date: null, venue_id: "ducilo" }
      return m.id === before[1].id ? { ...m, scheduled_date: "2027-06-12", scheduled_time: "10:00:00", venue_id: "ducilo" } : m
    })
    const { featured } = buildTournamentLanding(edition(), [{ ...c, matches }], VENUES)
    expect(featured.map((f) => f.id)).toEqual(before.map((f) => f.id))
    expect(featured[0].schedule).toBeNull()
    expect(featured[1].schedule).toMatchObject({ day: "Sábado 12", time: "10:00", venue: { name: "Ducilo" } })
  })

  it("antes de semifinales, el primer preclasificado y la ronda de su partido", () => {
    const [first] = buildTournamentLanding(edition(), [category(PRIMERA, 8, 1, 0)]).featured
    expect(first.label).toBe("Primer preclasificado")
    expect(first.categoryText).toBe("Single Caballeros Primera, cuartos de final")
  })
})

describe("buildTournamentLanding: finalizado", () => {
  it("campeón, rival y sets desde el ganador; sin destacados", () => {
    const c = finished(PRIMERA)
    const final = mainFinal(c)
    const played = withFinal(c, { winner_id: final.participant_b_id, score: "4-6 6-3 2-6", is_walkover: false })
    const landing = buildTournamentLanding(edition(), [played])
    const name = (id: string | null) => c.participants.find((p) => p.id === id)!.display_name
    expect(landing).toMatchObject({ status: "finished", statusText: "Finalizado", featured: [] })
    expect(landing.summary).toBe("Halle Open 2027: la única categoría, finalizada.")
    expect(landing.champions).toEqual([
      {
        categorySlug: PRIMERA,
        categoryText: "Single Caballeros Primera",
        name: name(final.participant_b_id),
        final: { opponent: name(final.participant_a_id), sets: ["6-4", "3-6", "6-2"], ending: null },
        linkText: "Ver cuadro",
      },
    ])
  })

  it("final por W.O.: la marca, sin el 6-0 6-0 que no se jugó", () => {
    const c = finished(PRIMERA)
    const wo = withFinal(c, { winner_id: mainFinal(c).participant_a_id, score: "6-0 6-0", is_walkover: true })
    expect(buildTournamentLanding(edition(), [wo]).champions[0].final).toMatchObject({ sets: [], ending: "W.O." })
  })

  it("dos zonas y final: campeón por la final y link a zonas", () => {
    const [champion] = buildTournamentLanding(edition(), [finished(PRIMERA, 6)]).champions
    expect(champion.final).not.toBeNull()
    expect(champion.linkText).toBe("Ver zonas")
  })

  it.each([2026, 2027])("zona única (%i): campeón sin final", (year) => {
    const [champion] = buildTournamentLanding(edition({ year }), [finished(PRIMERA, 5)]).champions
    expect(champion.name).toMatch(/^Jugador/)
    expect(champion.final).toBeNull()
  })

  it("una categoría sin terminar deja el torneo en juego", () => {
    expect(buildTournamentLanding(edition(), [finished(PRIMERA), category(SEGUNDA, 8, 3, 0)]).status).toBe("active")
  })

  it("una categoría sin sortear no impide que el torneo termine, pero no se la da por finalizada", () => {
    const landing = buildTournamentLanding(edition(), [finished(PRIMERA), { ...category(SEGUNDA, 8, 1, 0), matches: [] }])
    expect(landing.status).toBe("finished")
    expect(landing.summary).toBe("Halle Open: en qué ronda está cada categoría.")
    expect(landing.champions).toHaveLength(1)
  })

  it("2026 importado con zonas incompletas: vale el campeón de la final", () => {
    const c = finished(PRIMERA, 6)
    const zone = c.matches.find((m) => m.zone !== null)!
    const incomplete = { ...c, matches: c.matches.filter((m) => m !== zone) }
    const landing = buildTournamentLanding(edition({ year: 2026, status: "finished" }), [incomplete])
    expect(landing.rows[0].round.kind).toBe("finished")
    expect(landing.champions[0].final).not.toBeNull()
  })

  it("2027: si el estado guardado dice finalizado pero falta definir una categoría, sigue en juego", () => {
    const landing = buildTournamentLanding(edition({ status: "finished" }), [category(PRIMERA, 8, 3, 0)])
    expect(landing.status).toBe("active")
  })
})

describe("openRegistration", () => {
  const viewed = edition()
  const next = edition({ id: "e7", name: "Wimbledon", month: 7, status: "upcoming", registration_open: true })

  it("con el torneo en juego, el próximo con inscripción abierta", () => {
    const later = { ...next, id: "e1", name: "Australia Open", month: 1, year: 2028 }
    expect(openRegistration(viewed, "active", [viewed, later, next])).toEqual({
      name: "Wimbledon",
      detail: "Julio 2027, Grand Slam",
      href: "/circuito-del-parque/inscripcion", // hay dos abiertas
    })
    expect(openRegistration(viewed, "active", [{ ...next, month: 8 }])?.detail).toBe("Agosto 2027")
  })

  it("con una sola abierta, el botón va directo a su formulario; la del que se está jugando también cuenta", () => {
    expect(openRegistration(viewed, "active", [viewed, next])?.href).toBe(`/circuito-del-parque/inscripcion/${next.slug}`)
    const both = openRegistration(viewed, "active", [{ ...viewed, registration_open: true }, next])
    expect(both).toMatchObject({ name: "Wimbledon", href: "/circuito-del-parque/inscripcion" })
  })

  it("sin franja si no está en juego, si es el mismo torneo o si la inscripción está cerrada", () => {
    expect(openRegistration(viewed, "finished", [next])).toBeNull()
    expect(openRegistration(viewed, "upcoming", [next])).toBeNull()
    expect(openRegistration(viewed, "active", [{ ...viewed, registration_open: true }])).toBeNull()
    // Sin la migración 028 la columna no viene.
    expect(openRegistration(viewed, "active", [{ ...next, registration_open: undefined }])).toBeNull()
    expect(openRegistration(viewed, "active", [{ ...next, status: "finished" }])).toBeNull()
  })
})

describe("temporada", () => {
  it("2027: 12 meses, con el calendario donde no hay edición cargada", () => {
    const season = buildSeasonLine([edition(), edition({ id: "x", year: 2026, month: 1 })], 2027)
    expect(season).toHaveLength(12)
    expect(season[0]).toMatchObject({ name: "Australia Open", slug: null, status: null, isGrandSlam: true })
    expect(season[5]).toMatchObject({ name: "Halle Open", slug: "junio", status: "active", monthName: "Junio" })
    expect(seasonSummary(season, 2027)).toBe("Los 12 de la temporada 2027: Halle Open en juego y 11 por jugarse.")
  })

  it("otros años: un mes sin edición queda sin nombre", () => {
    const season = buildSeasonLine([edition({ year: 2026, status: "finished" })], 2026)
    expect(season.filter((e) => e.name !== null)).toHaveLength(1)
    expect(seasonSummary(season, 2026)).toBe("Temporada 2026: 1 finalizado.")
    expect(seasonSummary([], 2026)).toBe("Temporada 2026.")
  })
})

describe("textos y accesos", () => {
  it("ranking: desde 2027 el pase al Final Master sale de la Carrera", () => {
    expect(rankingAccessText(18, 2026)).toBe("18 categorías. Los 8 mejores de cada una juegan el Final Master.")
    expect(rankingAccessText(1, 2027)).toBe(
      "1 categoría. Los 8 primeros de la Carrera de cada una juegan el Final Master.",
    )
    expect(rankingAccessText(0, 2027)).toBeNull()
    expect(aboutText(2026)).toContain("ranking anual")
    expect(aboutText(2027)).not.toContain("anual")
  })

  it("accesos: Mid Master solo si existe; campeones si el Final Master terminó", () => {
    const labels = (input: Parameters<typeof aboutLinks>[0]) => aboutLinks(input).map((l) => l.label)
    const finalMaster = { slug: "final-master-2026", year: 2026 }
    expect(labels({ midMasterSlug: null, finalMaster: null })).toEqual(["Final Master"])
    expect(labels({ midMasterSlug: "mm", finalMaster: { ...finalMaster, status: "active" } })).toEqual([
      "Final Master",
      "Mid Master",
    ])
    expect(labels({ midMasterSlug: null, finalMaster: { ...finalMaster, status: "finished" } })).toEqual([
      "Campeones del Final Master 2026",
    ])
  })
})
