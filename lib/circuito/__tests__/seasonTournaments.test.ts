import { describe, expect, it } from "vitest"
import type { MmCategory, MmKnockoutMatch, MmMatch, MmZone } from "@/lib/mid-master/types"
import type { CategoryRound } from "../categoryRound"
import {
  activeTournamentRow,
  activeTournaments,
  buildCircuitTournaments,
  entryDestination,
  entryHero,
  entryRegistration,
  lastFinishedTournament,
  masterCategoryRound,
  masterChampions,
  nextTournament,
  seasonSummaryWithNext,
  tournamentRound,
  withNextTournament,
  yearTournamentRows,
  type MasterEditionInput,
} from "../seasonTournaments"
import { buildSeasonLine, landingEditionStatus, buildTournamentLanding, type LandingEditionInput } from "../tournamentLanding"
import { drawCategory } from "./drawCategory"

type Status = LandingEditionInput["status"]
const edition = (year: number, month: number, status: Status, over: Partial<LandingEditionInput> = {}): LandingEditionInput => ({
  id: `e-${year}-${month}`,
  slug: `t-${year}-${month}`,
  name: `Torneo ${month}`,
  year,
  month,
  status,
  ...over,
})
const mid = (year: number, status: Status): MasterEditionInput => ({
  id: `mid-${year}`,
  slug: `mid-master-${year}`,
  name: "Mid Master",
  year,
  status,
})
const final = (year: number, status: Status): MasterEditionInput => ({
  id: `final-${year}`,
  slug: `final-master-${year}`,
  name: "Final Master",
  year,
  status,
})
const season2026 = (last: Status = "finished") =>
  Array.from({ length: 12 }, (_, i) => edition(2026, i + 1, i === 11 ? last : "finished"))
const DECEMBER = { year: 2026, month: 12 }
const JUNE = { year: 2027, month: 6 }
const names = (list: { name: string }[]) => list.map((t) => t.name)

describe("buildCircuitTournaments", () => {
  it("completa 2027 con el calendario, en orden: Mid Master antes de Wimbledon, Final Master al final", () => {
    const all = buildCircuitTournaments([edition(2027, 1, "finished")], [], JUNE)
    expect(names(all)).toEqual([
      "Torneo 1", "Argentina Open", "Miami Open", "Monte Carlo", "Roland Garros", "Halle Open", "Mid Master",
      "Wimbledon", "Cincinnati Open", "US Open", "China Open", "Paris Open", "Belgrado Open", "Final Master",
    ])
    expect(all[1]).toMatchObject({ status: null, href: null })
  })

  it("un Master en borrador no se enlaza ni cuenta como cargado, y se ignoran las ediciones de prueba", () => {
    const all = buildCircuitTournaments([edition(2099, 1, "active")], [mid(2027, "upcoming")], JUNE)
    expect(all.find((t) => t.kind === "mid_master")).toMatchObject({ status: null, href: null })
    expect(activeTournaments(all)).toEqual([])
    // Sin calendario del año no se inventa nada.
    expect(buildCircuitTournaments([], [final(2025, "upcoming")], { year: 2025, month: 3 })).toEqual([])
  })
})

describe("entrada (R8)", () => {
  const destination = (editions: LandingEditionInput[], masters: MasterEditionInput[]) =>
    entryDestination(activeTournaments(buildCircuitTournaments(editions, masters, DECEMBER)))

  it("con uno solo va directo, sea común o Master", () => {
    expect(destination(season2026("active"), [mid(2026, "finished")])).toBe("/circuito-del-parque/torneos/t-2026-12")
    expect(destination(season2026(), [final(2026, "active")])).toBe("/circuito-del-parque/especiales/final-master-2026")
  })

  it("con más de uno, a la página de torneos; sin ninguno, null", () => {
    expect(destination(season2026("active"), [final(2026, "active")])).toBe("/circuito-del-parque/torneos")
    expect(destination(season2026(), [final(2026, "finished")])).toBeNull()
    expect(destination([], [])).toBeNull()
  })

  it("los activos van del mes más reciente al más viejo, también entre años", () => {
    const editions = [edition(2026, 11, "active"), edition(2026, 12, "active"), edition(2027, 1, "active")]
    const all = buildCircuitTournaments(editions, [final(2026, "active")], { year: 2027, month: 1 })
    expect(names(activeTournaments(all))).toEqual(["Torneo 1", "Torneo 12", "Final Master", "Torneo 11"])
  })
})

describe("sin torneo en juego (R9)", () => {
  it("el próximo puede ser del año que viene, aunque no esté cargado", () => {
    const all = buildCircuitTournaments(season2026(), [final(2026, "finished")], DECEMBER)
    const next = nextTournament(all, DECEMBER)
    expect(entryHero(next)).toEqual({
      name: "Australia Open",
      status: "upcoming",
      statusText: "Próximo torneo",
      facts: ["Enero 2027", "Grand Slam"],
    })

    const line = buildSeasonLine(season2026(), 2026)
    const withNext = withNextTournament(line, 2026, next)
    expect(withNext).toHaveLength(13)
    expect(withNext[12]).toMatchObject({ monthName: "Enero 2027", name: "Australia Open", isNext: true })
    expect(seasonSummaryWithNext(line, 2026, next)).toBe(
      "Los 12 de la temporada 2026: 12 finalizados. Próximo: Australia Open, enero 2027.",
    )
  })

  it("anuncia la inscripción solo si está abierta; sin la columna (migración 028) figura cerrada", () => {
    const hero = (registration_open?: boolean) =>
      entryHero(nextTournament(buildCircuitTournaments([edition(2027, 6, "upcoming", { registration_open })], [], JUNE), JUNE))
    expect(hero(true)).toMatchObject({ status: "registration_open", statusText: "Inscripción abierta", facts: ["Junio 2027"] })
    expect(hero(false).statusText).toBe("Próximo torneo")
    expect(hero().statusText).toBe("Próximo torneo")
  })

  it("«Inscribirme» sin torneo en juego: al formulario del próximo, a la página con todas, o en la franja si la abierta es otra", () => {
    const open = { registration_open: true }
    const registration = (editions: ReturnType<typeof edition>[], now = JUNE) =>
      entryRegistration(nextTournament(buildCircuitTournaments(editions, [], now), now), editions, [])
    const june = edition(2027, 6, "upcoming", open)
    const july = edition(2027, 7, "upcoming", open)
    expect(registration([june])).toEqual({ heroHref: `/circuito-del-parque/inscripcion/${june.slug}`, strip: null })
    expect(registration([june, july])).toEqual({ heroHref: "/circuito-del-parque/inscripcion", strip: null })
    // En julio el próximo es el Mid Master, que no tiene inscripción online.
    expect(registration([july], { year: 2027, month: 7 })).toEqual({
      heroHref: null,
      strip: { name: july.name, detail: "Julio 2027, Grand Slam", href: `/circuito-del-parque/inscripcion/${july.slug}` },
    })
    expect(registration([edition(2027, 6, "upcoming")])).toEqual({ heroHref: null, strip: null })
  })

  it("no toma por próximo uno viejo que quedó sin resultados", () => {
    const editions = [edition(2027, 3, "upcoming"), edition(2027, 7, "upcoming"), edition(2027, 6, "finished")]
    const all = buildCircuitTournaments(editions, [mid(2027, "finished")], JUNE)
    const next = nextTournament(all, JUNE)
    expect(next?.month).toBe(7)
    const line = withNextTournament(buildSeasonLine(editions, 2027), 2027, next)
    expect(line).toHaveLength(12)
    expect(line.filter((e) => e.isNext).map((e) => e.month)).toEqual([7])
  })

  it("si el próximo es un Master no se marca ningún mes de la línea", () => {
    const all = buildCircuitTournaments([edition(2027, 6, "finished")], [], JUNE)
    const next = nextTournament(all, JUNE)
    expect(next?.name).toBe("Mid Master")
    expect(withNextTournament(buildSeasonLine([], 2027), 2027, next).some((e) => e.isNext)).toBe(false)
  })

  it("sin ningún torneo por delante lo dice, sin inventar uno", () => {
    const now = { year: 2028, month: 1 }
    const next = nextTournament(buildCircuitTournaments([], [], now), now)
    expect(next).toBeNull()
    expect(entryHero(next)).toMatchObject({ name: "Circuito del Parque", statusText: "Sin torneo en juego", facts: [] })
    expect(withNextTournament([], 2028, next)).toEqual([])
    expect(seasonSummaryWithNext([], 2028, next)).toBe("Temporada 2028.")
  })

  it("el último terminado es el último de la temporada, común o Master", () => {
    const last = (editions: LandingEditionInput[], masters: MasterEditionInput[], now = DECEMBER) =>
      lastFinishedTournament(buildCircuitTournaments(editions, masters, now), now)?.id
    expect(last(season2026(), [mid(2026, "finished"), final(2026, "finished")])).toBe("final-2026")
    expect(last(season2026(), [mid(2026, "finished")])).toBe("e-2026-12")
    const july = [edition(2027, 6, "finished"), edition(2027, 7, "upcoming")]
    expect(last(july, [final(2026, "finished"), mid(2027, "finished")], { year: 2027, month: 7 })).toBe("mid-2027")
    expect(last([], [])).toBeUndefined()
  })
})

const round = (roundsToFinal: number, label: string): CategoryRound => ({ kind: "elimination", roundsToFinal, label })
const SEMIS = round(1, "Semifinales")
const ZONAS: CategoryRound = { kind: "zones", label: "Zonas" }
const FIN: CategoryRound = { kind: "finished", label: "Finalizado" }

describe("página de torneos (P4)", () => {
  const all = buildCircuitTournaments(
    [edition(2027, 1, "finished"), edition(2027, 6, "active"), edition(2027, 7, "upcoming"), edition(2026, 12, "finished")],
    [],
    JUNE,
  )

  it("activos: la ronda más avanzada de sus categorías y los datos del torneo", () => {
    const june = all.find((t) => t.status === "active")!
    expect(activeTournamentRow(june, [round(2, "Cuartos de final"), SEMIS, FIN, ZONAS, SEMIS])).toEqual({
      id: "e-2027-6",
      name: "Torneo 6",
      href: "/circuito-del-parque/torneos/t-2027-6",
      round: "Semifinales",
      isFinal: false,
      detail: "En juego. 5 categorías, junio 2027",
    })
    expect(activeTournamentRow(june, [round(0, "Final")])).toMatchObject({
      isFinal: true,
      detail: "En juego. 1 categoría, junio 2027",
    })
    expect(activeTournamentRow(june, [])).toMatchObject({ round: null, detail: "En juego. Junio 2027" })
  })

  it("sin nadie en eliminación es Zonas", () => {
    expect(tournamentRound([FIN, ZONAS])).toBe(ZONAS)
    expect(tournamentRound([FIN])).toBeNull()
  })

  it("el resto: solo los del año, con mes y estado", () => {
    const rows = yearTournamentRows(all, JUNE)
    expect(rows.map((r) => `${r.monthName} ${r.name}: ${r.statusText}`).slice(0, 7)).toEqual([
      "Enero Torneo 1: Finalizado",
      "Febrero Argentina Open: Sin datos",
      "Marzo Miami Open: Sin datos",
      "Abril Monte Carlo: Sin datos",
      "Mayo Roland Garros: Sin datos",
      "Julio Mid Master: Por jugarse",
      "Julio Torneo 7: Por jugarse",
    ])
    expect(rows).toHaveLength(13)
    expect(rows.filter((r) => r.isGrandSlam).map((r) => r.monthName)).toEqual(["Enero", "Mayo", "Julio", "Septiembre"])
  })
})

describe("landingEditionStatus", () => {
  it.each([{ place: 1 as const }, undefined])("dice lo mismo que la landing (empate de zona: %o)", (zoneTie) => {
    const { participants, matches, tieChoices } = drawCategory(5, 99, 0, { zoneTie })
    const category = { name: "Damas Primera", slug: "damas-primera-single", type: "single" as const, drawSize: 5, participants, matches, tieChoices, shownNames: {} }
    const finished = edition(2027, 6, "finished")
    const status = landingEditionStatus(finished, [category])
    expect(status).toBe(buildTournamentLanding(finished, [category]).status)
  })

  it("sin cuadros queda el estado guardado", () => {
    expect(landingEditionStatus(edition(2027, 6, "finished"), [{ drawSize: null, matches: [], tieChoices: [] }])).toBe("finished")
  })

  it.each([null, 8])("en juego sin ningún partido (cuadro de %s): por jugarse, también en su landing", (drawSize) => {
    const june = edition(2027, 6, "active")
    const category = { name: "Damas Primera", slug: "damas-primera-single", type: "single" as const, drawSize, participants: [], matches: [], tieChoices: [], shownNames: {} }
    expect(landingEditionStatus(june, [category])).toBe("upcoming")
    expect(landingEditionStatus(june, [])).toBe("upcoming")
    expect(buildTournamentLanding(june, [category])).toMatchObject({ status: "upcoming", statusText: "Por jugarse" })
    const drawn = { ...category, drawSize: 8, ...drawCategory(8, 1, 1) }
    expect(landingEditionStatus(june, [category, drawn])).toBe("active")
  })
})

describe("Mid y Final Master", () => {
  const match = (over: Partial<MmMatch> = {}): MmMatch => ({
    id: "m",
    participantAId: "a",
    participantBId: "b",
    status: "pending",
    ...over,
  })
  const played = { status: "played" as const, winnerId: "a" }
  const ko = (phase: "semifinal" | "final", over: Partial<MmKnockoutMatch> = {}): MmKnockoutMatch => ({
    id: phase,
    phase,
    label: phase,
    participantAId: "a",
    participantBId: "b",
    participantALabel: "Aromo Ana / Boldo Bea",
    participantBLabel: "Ceibo Carla / Drago Delia",
    status: "pending",
    ...over,
  })
  const category = (zone: MmMatch[], semis: [boolean, boolean], last: Partial<MmKnockoutMatch> = {}): MmCategory => ({
    id: "c",
    slug: "damas-segunda-dobles",
    name: "Doble Damas Segunda",
    shortName: "",
    type: "doubles",
    zoneSize: 4,
    zones: [{ participants: [], matches: zone } as unknown as MmZone, { participants: [], matches: [] } as unknown as MmZone],
    knockout: {
      semifinal1: ko("semifinal", semis[0] ? played : {}),
      semifinal2: ko("semifinal", semis[1] ? played : {}),
      final: ko("final", last),
    },
  })

  it("ronda: la más temprana con partidos sin jugar", () => {
    const label = (c: MmCategory) => masterCategoryRound(c).label
    expect(label(category([], [false, false]))).toBe("Sin sortear")
    expect(label(category([match(played), match()], [false, false]))).toBe("Zonas")
    expect(label(category([match(played)], [false, false]))).toBe("Semifinales")
    expect(label(category([match(played)], [true, false]))).toBe("Semifinales")
    expect(label(category([match(played)], [true, true]))).toBe("Final")
    expect(label(category([match(played)], [true, true], played))).toBe("Finalizado")
  })

  it("campeones: nombre completo y resultado desde el lado del ganador", () => {
    const [champion] = masterChampions([category([], [true, true], { status: "played", winnerId: "b", score: "4-6 6-3 2-6" })])
    expect(champion).toEqual({
      categorySlug: "damas-segunda-dobles",
      categoryText: "Doble Damas Segunda",
      name: "Ceibo Carla / Drago Delia",
      final: { opponent: "Aromo Ana / Boldo Bea", sets: ["6-4", "3-6", "6-2"], ending: null },
      linkText: "Ver cuadro",
    })
  })

  it("W.O. sin el 6-0 6-0; sin resultado, solo el campeón; sin final cargada no aparece", () => {
    const finalOf = (over: Partial<MmKnockoutMatch>) => masterChampions([category([], [true, true], over)])
    expect(finalOf({ ...played, score: "6-0 6-0", isWalkover: true })[0].final).toMatchObject({ sets: [], ending: "W.O." })
    expect(finalOf(played)[0].final).toBeNull()
    expect(finalOf({})).toEqual([])
  })
})
