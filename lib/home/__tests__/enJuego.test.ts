import { describe, it, expect } from "vitest"
import {
  buildFinalMasterEnJuego,
  buildInterparqueEnJuego,
  buildLigaEnJuego,
  countPlayedCategories,
  firstPendingRegularRound,
  pickCircuitoEditions,
} from "../enJuego"
import type { Tournament } from "@/lib/tournament/types"

function round(round_number: number, statuses: string[], phase: "regular" | "semifinal" = "regular") {
  return { phase, round_number, name: `Fecha ${round_number}`, series: statuses.map((status) => ({ status })) }
}

function tournament(overrides: Partial<Tournament>): Tournament {
  return { id: "t", name: "Liga de Invierno", slug: "liga-invierno-2026", season: 2026, status: "active", registration_open: false, ...overrides }
}

describe("firstPendingRegularRound", () => {
  it("devuelve la primera fecha regular con series sin terminar", () => {
    const rounds = [round(1, ["completed", "walkover"]), round(2, ["completed", "scheduled"]), round(3, ["scheduled"])]
    expect(firstPendingRegularRound([rounds])).toBe(2)
  })

  it("con varias categorías toma la más atrasada", () => {
    const a = [round(1, ["completed"]), round(2, ["completed"]), round(3, ["scheduled"])]
    const b = [round(1, ["completed"]), round(2, ["rescheduled"])]
    expect(firstPendingRegularRound([a, b])).toBe(2)
  })

  it("ignora playoffs y series canceladas", () => {
    const rounds = [round(1, ["completed", "cancelled"]), round(1, ["scheduled"], "semifinal")]
    expect(firstPendingRegularRound([rounds])).toBeNull()
  })
})

describe("buildLigaEnJuego", () => {
  it("temporada activa: muestra su fecha en juego", () => {
    const result = buildLigaEnJuego([tournament({})], [[round(1, ["scheduled"])]])
    expect(result).toEqual({ kind: "fecha", title: "Liga de Invierno 2026", slug: "liga-invierno-2026", round: 1 })
  })

  it("temporada activa sin fechas regulares pendientes: playoffs", () => {
    const result = buildLigaEnJuego([tournament({})], [[round(1, ["completed"])]])
    expect(result?.kind).toBe("playoffs")
  })

  it("activa con inscripción abierta y sin series: inscripcion", () => {
    const result = buildLigaEnJuego([tournament({ registration_open: true })], [[]])
    expect(result).toEqual({ kind: "inscripcion", title: "Liga de Invierno 2026", slug: "liga-invierno-2026" })
  })

  it("activa cerrada y sin series: sorteo", () => {
    expect(buildLigaEnJuego([tournament({})], [[round(1, [])]])?.kind).toBe("sorteo")
    expect(buildLigaEnJuego([tournament({})], [])?.kind).toBe("sorteo")
  })

  it("sin temporada activa: anuncia la próxima", () => {
    const tournaments = [
      tournament({ status: "finished" }),
      tournament({ name: "Liga de Invierno", slug: "liga-invierno-2027", season: 2027, status: "upcoming" }),
      tournament({ name: "Liga de Verano", slug: "liga-verano-2026-2027", season: 2026, status: "upcoming" }),
    ]
    expect(buildLigaEnJuego(tournaments, [])).toEqual({
      kind: "proximamente",
      title: "Liga de Verano 26/27",
      slug: "liga-verano-2026-2027",
    })
  })

  it("sin temporada activa ni próxima: nada", () => {
    expect(buildLigaEnJuego([tournament({ status: "finished" })], [])).toBeNull()
  })
})

describe("pickCircuitoEditions", () => {
  const e = (slug: string, month: number, status: "upcoming" | "active" | "finished") => ({ slug, name: slug, year: 2026, month, status })
  const slugs = (list: { slug: string }[]) => list.map((x) => x.slug)

  it("devuelve todas las ediciones activas", () => {
    expect(slugs(pickCircuitoEditions([e("ago", 8, "finished"), e("oct", 10, "active"), e("sep", 9, "active"), e("nov", 11, "upcoming")]))).toEqual(["sep", "oct"])
  })

  it("sin activa, la próxima más cercana", () => {
    expect(slugs(pickCircuitoEditions([e("nov", 11, "upcoming"), e("oct", 10, "upcoming")]))).toEqual(["oct"])
  })

  it("sin activa ni próxima, la última jugada", () => {
    expect(slugs(pickCircuitoEditions([e("jul", 7, "finished"), e("ago", 8, "finished")]))).toEqual(["ago"])
  })

  it("sin ediciones, lista vacía", () => {
    expect(pickCircuitoEditions([])).toEqual([])
  })
})

describe("countPlayedCategories", () => {
  it("cuenta solo las categorías con cuadro armado", () => {
    expect(countPlayedCategories([{ draw_size: 16 }, { draw_size: null }, { draw_size: 8 }])).toBe(2)
  })
})

describe("buildInterparqueEnJuego", () => {
  it("cuenta jugadores activos y partidos jugados", () => {
    const players = [{ active: true }, { active: true }, { active: false }]
    const matches = [{ status: "completed" }, { status: "scheduled" }, { status: "completed" }]
    expect(buildInterparqueEnJuego(players, matches)).toEqual({ players: 2, matchesPlayed: 2 })
  })
})

describe("buildFinalMasterEnJuego", () => {
  const edition = (status: string) => ({ name: "Final Master 2026", slug: "final-master-2026", status })
  const summaries = [
    { hasDraw: true, playedMatches: 4 },
    { hasDraw: true, playedMatches: 2 },
    { hasDraw: false, playedMatches: 0 },
  ]

  it("en juego: cuenta categorías con cuadros y partidos jugados", () => {
    expect(buildFinalMasterEnJuego(edition("active"), summaries)).toEqual({
      title: "Final Master 2026",
      slug: "final-master-2026",
      categories: 2,
      matchesPlayed: 6,
    })
  })

  it("próxima (upcoming), finalizada o sin edición: no aparece", () => {
    expect(buildFinalMasterEnJuego(edition("upcoming"), summaries)).toBeNull()
    expect(buildFinalMasterEnJuego(edition("finished"), summaries)).toBeNull()
    expect(buildFinalMasterEnJuego(null, [])).toBeNull()
  })
})
