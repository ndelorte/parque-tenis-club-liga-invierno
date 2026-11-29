import { describe, it, expect } from "vitest"
import {
  buildFinalMasterEnJuego,
  buildInterparqueEnJuego,
  circuitoDetail,
  buildLigaEnJuego,
  countPlayedCategories,
  firstPendingRegularRound,
  pickCircuitoEditions,
  pickCircuitoEditionsForBoard,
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
  const edition = (status: string) => ({ slug: "final-master-2026", status })

  it("solo cuenta mientras la edición está activa", () => {
    expect(buildFinalMasterEnJuego(edition("active"))).toEqual({ slug: "final-master-2026" })
    expect(buildFinalMasterEnJuego(edition("upcoming"))).toBeNull()
    expect(buildFinalMasterEnJuego(edition("finished"))).toBeNull()
    expect(buildFinalMasterEnJuego(null)).toBeNull()
  })
})

describe("circuitoDetail", () => {
  const fm = { slug: "final-master-2026" }
  const mensuales = [{ title: "China Open" }, { title: "Paris Open" }]

  it("sin Final Master: los torneos mensuales, como antes", () => {
    expect(circuitoDetail(null, mensuales)).toBe("China Open - Paris Open")
  })
  it("con Final Master va primero y resume los mensuales", () => {
    expect(circuitoDetail(fm, mensuales)).toBe("Final Master y 2 torneos más")
    expect(circuitoDetail(fm, [mensuales[0]])).toBe("Final Master y 1 torneo más")
    expect(circuitoDetail(fm, [])).toBe("Final Master")
  })
})

describe("pickCircuitoEditionsForBoard", () => {
  const e = (slug: string, month: number, status: "upcoming" | "active" | "finished") => ({ slug, name: slug, year: 2026, month, status })
  const slugs = (list: { slug: string }[]) => list.map((x) => x.slug)

  it("sin Final Master: igual que pickCircuitoEditions (incluye el próximo o el último)", () => {
    expect(slugs(pickCircuitoEditionsForBoard([e("nov", 11, "finished"), e("dic", 12, "upcoming")], false))).toEqual(["dic"])
    expect(slugs(pickCircuitoEditionsForBoard([e("oct", 10, "finished"), e("nov", 11, "finished")], false))).toEqual(["nov"])
  })

  it("con Final Master: solo los mensuales en juego", () => {
    expect(slugs(pickCircuitoEditionsForBoard([e("oct", 10, "active"), e("nov", 11, "active")], true))).toEqual(["oct", "nov"])
  })

  it("con Final Master y sin mensuales en juego: ninguno (ni el próximo ni el último terminado)", () => {
    expect(pickCircuitoEditionsForBoard([e("nov", 11, "finished"), e("dic", 12, "upcoming")], true)).toEqual([])
    expect(pickCircuitoEditionsForBoard([e("nov", 11, "finished")], true)).toEqual([])
  })
})
