import { describe, expect, it } from "vitest"
import type { MmCategory, MmKnockoutMatch, MmMatch } from "@/lib/mid-master/types"
import {
  defaultStoryDay,
  masterDatedMatches,
  monthlyDatedMatches,
  storyDayLabel,
  storyDays,
  storyFileName,
  storyPages,
  storySummary,
  unconfirmedText,
  type DatedMatch,
} from "../dayStory"
import { venueList } from "../venues"
import type { ZoneInput } from "../zoneView"

const venues = venueList([{ id: "ducilo", name: "Ducilo", address: "x", mapUrl: "https://x" }])
const edition = { month: 2, year: 2027, status: "active" as const }
const SEGUNDA = { slug: "caballeros-segunda-single", name: "Caballeros Segunda", type: "single" as const }
const DAY = "2027-02-06"

type Row = ZoneInput["matches"][number]
const row = (id: string, over: Partial<Row> = {}): Row => ({
  id, bracket: "main", round_number: 1, position: 0, zone: null, participant_a_id: null, participant_b_id: null,
  winner_id: null, score: null, is_walkover: false, scheduled_date: DAY, scheduled_time: "10:00:00", venue_id: null, ...over,
})
const people = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, seed: i + 1, player_id: `j${i + 1}`, player_2_id: null, display_name: `Jugador ${i + 1}` }))
const input = (drawSize: number, matches: Row[], over: Partial<ZoneInput> = {}): ZoneInput => ({
  drawSize, participants: people(drawSize), shownNames: {}, matches, tieChoices: [], venues, ...over,
})
const names = (m: Pick<DatedMatch, "sides">) => m.sides.map((s) => (s.seed ? `${s.name} (${s.seed})` : s.name)).join(" vs ")
const monthly = (drawSize: number, matches: Row[], over?: Partial<ZoneInput>) => monthlyDatedMatches(edition, SEGUNDA, input(drawSize, matches, over))

// Cuadro de 16 con 9 inscriptos en adelante: las cuatro rondas.
const draw16 = (over: Record<string, Partial<Row>> = {}) =>
  [8, 4, 2, 1].flatMap((count, r) =>
    Array.from({ length: count }, (_, position) => {
      const id = `${r + 1}-${position}`
      return row(id, { round_number: r + 1, position, scheduled_date: null, scheduled_time: null, ...over[id] })
    }),
  )

describe("los partidos de una categoría por eliminación", () => {
  it("hora, sede, categoría, ronda y preclasificado, como en la web", () => {
    const day = { scheduled_date: DAY, scheduled_time: "09:30:00" }
    const [r16, quarter, semi, final] = monthly(16, draw16({
      "1-0": { ...day, participant_a_id: "p1", participant_b_id: "p16", venue_id: "ducilo" },
      "2-0": day,
      "3-1": { ...day, scheduled_time: null },
      "4-0": day,
    }))
    expect(r16).toEqual({
      date: DAY, time: "9:30", venue: { name: "Ducilo", other: true }, category: "Single Caballeros Segunda", round: "Octavos", played: false, unconfirmed: null,
      sides: [{ name: "Jugador 1", seed: 1 }, { name: "Jugador 16", seed: null }],
    })
    expect(quarter).toMatchObject({ round: "Cuartos", venue: { name: "Parque Tenis", other: false } })
    expect(names(quarter)).toBe("Por definir vs Por definir")
    expect(quarter.unconfirmed).toBe("open_slot")
    expect(semi).toMatchObject({ round: "Semifinal", time: null })
    expect(final.round).toBe("Final")
  })

  it("en dobles, solo apellidos; no está confirmado con un «A confirmar» ni con una pareja sin compañero", () => {
    const entrant = (id: string, display_name: string, player_id: string | null = null, player_2_id: string | null = null) =>
      ({ id, seed: null, player_id, player_2_id, display_name })
    const pairs = {
      p1: [entrant("p1", "Rivas Ana / Salas Eva", "j1", "j2"), "Rivas / Salas"],
      challonge: [entrant("challonge", "Paz Ana / Gil Eva"), "Paz / Gil"],
      reservado: [entrant("reservado", "A confirmar"), "A"],
      sola: [entrant("sola", "Lopez Ana", "j3"), "Lopez"],
      pendiente: [entrant("pendiente", "Lopez Ana / A confirmar", "j3"), "Lopez / A"],
    } as const
    const against = (rival: keyof typeof pairs) => {
      const participants = [...people(8).slice(2), pairs.p1[0], pairs[rival][0]]
      const shownNames = Object.fromEntries(Object.values(pairs).map(([p, name]) => [p.id, p.id === "reservado" ? p.display_name : name]))
      const [match] = monthlyDatedMatches(edition, { slug: "d", name: "Mixto Segunda", type: "dobles" },
        input(8, [row("a", { participant_a_id: "p1", participant_b_id: rival })], { participants, shownNames }))
      return match
    }
    expect(against("challonge")).toMatchObject({ category: "Doble Mixto Segunda", unconfirmed: null })
    expect(names(against("challonge"))).toBe("Rivas / Salas vs Paz / Gil")
    for (const rival of ["reservado", "sola", "pendiente"] as const) expect(against(rival).unconfirmed, rival).toBe("to_confirm")
  })

  it("con un lugar sin definir y el otro «A confirmar», cuenta una vez, por el lugar", () => {
    const participants = [...people(8).slice(0, 7), { id: "p8", seed: null, player_id: null, player_2_id: null, display_name: "A confirmar" }]
    const found = monthly(8, [
      row("a", { participant_a_id: "p8", round_number: 2 }), row("b", { participant_a_id: "p1", participant_b_id: "p8" }),
    ], { participants })
    expect(found.map((m) => m.unconfirmed)).toEqual(["to_confirm", "open_slot"])
  })

  it("un pase libre nunca figura, tampoco el del repechaje, que además dice que lo es", () => {
    const rep = (id: string, over: Partial<Row>) => row(id, { bracket: "repechaje", ...over })
    const found = monthly(16, [
      ...draw16({ "1-0": { scheduled_date: DAY, participant_a_id: "p1" } }),
      rep("r1", { participant_b_id: "p5" }),
      rep("r2", { position: 1, participant_a_id: "p6", participant_b_id: "p7" }),
      rep("r3", { round_number: 2, participant_a_id: "p5" }),
    ])
    expect(found.map((m) => `${m.round}: ${names(m)}`)).toEqual([
      "Repechaje, semifinal: Jugador 6 (6) vs Jugador 7 (7)",
      "Repechaje, final: Jugador 5 (5) vs Por definir",
    ])
  })

  it("sin día no figura; sin sedes leídas o con una que no está en la lista, no se afirma ninguna", () => {
    expect(monthly(8, [row("a", { scheduled_date: null, scheduled_time: null, venue_id: "ducilo" })])).toEqual([])
    expect(monthly(8, [row("a")], { venues: null })[0].venue).toBeNull()
    expect(monthly(8, [row("a", { venue_id: "otra" })])[0].venue).toBeNull()
    // Sin la migración 034 la columna no viene: la de siempre, como en la web.
    const old = row("a")
    delete old.venue_id
    expect(monthly(8, [old], { venues: venueList([]) })[0].venue).toEqual({ name: "Parque Tenis", other: false })
  })
})

describe("los partidos de una categoría por zonas", () => {
  const zone = (letter: "A" | "B", [a, b, c]: string[], first: number) =>
    [[a, b], [b, c], [a, c]].map(([x, y], i) => row(`${letter}${i}`, { zone: letter, position: first + i, participant_a_id: x, participant_b_id: y }))

  it("dos zonas: la zona, y en semifinales y final lo mismo que dice la web de quien falta", () => {
    const found = monthly(6, [
      ...zone("A", ["p1", "p4", "p5"], 0),
      ...zone("B", ["p2", "p3", "p6"], 3),
      row("s1", { round_number: 2 }), row("s2", { round_number: 2, position: 1 }), row("f", { round_number: 3 }),
    ])
    expect(found.map((m) => m.round)).toEqual(["Zona A", "Zona A", "Zona A", "Zona B", "Zona B", "Zona B", "Semifinal", "Semifinal", "Final"])
    expect(found.slice(-3).map(names)).toEqual([
      "1.º de la Zona A vs 2.º de la Zona B",
      "1.º de la Zona B vs 2.º de la Zona A",
      "Ganador de la semifinal 1 vs Ganador de la semifinal 2",
    ])
    expect(found.map((m) => m.unconfirmed)).toEqual([...Array(6).fill(null), ...Array(3).fill("open_slot")])
  })

  it("una sola zona lleva el nombre que tiene en la web", () => {
    const pairs = [["p1", "p2"], ["p3", "p4"], ["p1", "p3"], ["p2", "p4"], ["p1", "p4"], ["p2", "p3"]]
    const found = monthly(4, [
      ...pairs.map(([a, b], position) => row(`z${position}`, { position, participant_a_id: a, participant_b_id: b })),
      row("f", { round_number: 2 }),
    ])
    expect(found.map((m) => m.round)).toEqual([...Array(6).fill("Zona única"), "Final"])
  })
})

it("Mid Master y Final Master: zonas, semifinales y final, con apellidos en dobles", () => {
  const participants = (from: number) => [0, 1].map((i) => ({ id: `m${from + i}`, displayName: `Paz ${from + i} Ana / Gil Eva`, seed: from + i }))
  const match = (id: string, over: Partial<MmMatch> = {}): MmMatch => ({ id, participantAId: "", participantBId: "", status: "pending", scheduledDate: DAY, scheduledTime: "18:00", ...over })
  const knockout = (id: string, phase: "semifinal" | "final", over: Partial<MmKnockoutMatch> = {}): MmKnockoutMatch => ({
    id, phase, label: "", participantALabel: "Por definir", participantBLabel: "Por definir", status: "pending", scheduledDate: DAY, ...over,
  })
  const category: MmCategory = {
    id: "c", slug: "mixto", name: "Mixto Primera", shortName: "", type: "doubles", zoneSize: 4,
    zones: [
      { id: "a", name: "Zona A", participants: participants(1), matches: [match("z1", { participantAId: "m1", participantBId: "m2", venueId: "ducilo" })], standings: [] },
      { id: "b", name: "Zona B", participants: participants(3), matches: [match("z2", { status: "walkover" }), match("z3", { scheduledDate: undefined })], standings: [] },
    ],
    knockout: { semifinal1: knockout("s1", "semifinal"), semifinal2: knockout("s2", "semifinal", { scheduledDate: undefined }), final: knockout("f", "final") },
  }
  const found = masterDatedMatches({ name: "Mid Master", year: 2027, status: "active" }, category, venues)
  expect(found.map((m) => `${m.time} ${m.round}: ${names(m)}${m.played ? ", jugado" : ""}`)).toEqual([
    "18:00 Zona A: Paz / Gil (1) vs Paz / Gil (2)",
    "18:00 Zona B: Por definir vs Por definir, jugado",
    "null Semifinal: 1.º de la Zona A vs 2.º de la Zona B",
    "null Final: Ganador de la semifinal 1 vs Ganador de la semifinal 2",
  ])
  expect(found[0]).toMatchObject({ category: "Doble Mixto Primera", venue: { name: "Ducilo", other: true }, unconfirmed: null })
  expect(found.slice(2).map((m) => m.unconfirmed)).toEqual(["open_slot", "open_slot"])

  // Una pareja con el compañero "A confirmar" no está confirmada, aunque la web la muestre.
  category.zones[0].participants[1].displayName = "Paz 2 Ana / A confirmar"
  const [pending] = masterDatedMatches({ name: "Mid Master", year: 2027, status: "active" }, category, venues)
  expect([names(pending), pending.unconfirmed]).toEqual(["Paz / Gil (1) vs Paz / A confirmar (2)", "to_confirm"])
})

describe("días y reparto", () => {
  const match = (over: Partial<DatedMatch> = {}): DatedMatch => ({
    date: DAY, time: "10:00", venue: null, category: "", round: "", played: false, unconfirmed: null,
    sides: [{ name: "a", seed: null }, { name: "b", seed: null }], ...over,
  })

  it("solo días con algo por jugar, en orden; por hora, la misma hora en el orden recibido y sin hora al final", () => {
    const days = storyDays([
      match({ category: "sin hora", time: null }), match({ category: "2", time: "10:00" }), match({ category: "3", time: "10:00" }), match({ category: "1", time: "9:00" }),
      match({ played: true }), match({ date: "2027-02-05" }), match({ date: "2027-02-04", played: true }),
    ])
    expect(days.map((d) => d.date)).toEqual(["2027-02-05", DAY])
    expect(days[1].matches.map((m) => m.category)).toEqual(["1", "2", "3", "sin hora"])
    expect(days[1].played).toBe(1)
  })

  it.each([[1, [1]], [8, [8]], [9, [5, 4]], [13, [7, 6]], [17, [6, 6, 5]], [25, [7, 6, 6, 6]]])("%i partidos", (n, sizes) => {
    const pages = storyPages(Array.from({ length: n }, (_, i) => i))
    expect(pages.map((p) => p.length).sort((a, b) => b - a)).toEqual(sizes)
    expect(pages.flat()).toEqual(Array.from({ length: n }, (_, i) => i))
  })

  it("ofrece primero hoy o el próximo; si ya pasaron, el último", () => {
    const days = storyDays([match(), match({ date: "2027-02-08" })])
    expect(["2027-02-01", DAY, "2027-02-07", "2027-03-01"].map((today) => defaultStoryDay(days, today))).toEqual([DAY, DAY, "2027-02-08", "2027-02-08"])
    expect(defaultStoryDay([], DAY)).toBeNull()
  })

  it("los que no están confirmados no salen; un día sin ninguno no se ofrece", () => {
    const days = storyDays([
      match(), match({ unconfirmed: "open_slot" }), match({ unconfirmed: "to_confirm" }), match({ played: true, unconfirmed: "to_confirm" }),
      match({ date: "2027-02-05", unconfirmed: "open_slot" }), match({ date: "2027-02-07", unconfirmed: "to_confirm" }),
    ])
    expect(days.map((d) => [d.date, d.matches.length, d.played, d.unconfirmed])).toEqual([
      ["2027-02-05", 0, 0, { open_slot: 1, to_confirm: 0 }],
      [DAY, 1, 1, { open_slot: 1, to_confirm: 1 }],
      ["2027-02-07", 0, 0, { open_slot: 0, to_confirm: 1 }],
    ])
    expect(["2027-02-05", "2027-02-07"].map((today) => defaultStoryDay(days, today))).toEqual([DAY, DAY])
    expect(defaultStoryDay([days[0]], DAY)).toBeNull()
    expect(unconfirmedText(days)).toBe("sin confirmar: 4 (2 con un rival sin definir y 2 con alguien «A confirmar» o una pareja incompleta)")
  })

  it("dice cuántos salen y, por separado, cuántos quedaron afuera y por qué", () => {
    const nine = Array.from({ length: 9 }, () => match())
    const [day] = storyDays([...nine, match({ played: true }), match({ played: true }), match({ unconfirmed: "open_slot" })])
    expect(storySummary(day)).toEqual([
      "9 partidos en 2 imágenes.",
      "No salen, ya jugados o con W.O.: 2.",
      "No salen, sin confirmar: 1 (1 con un rival sin definir).",
    ])
    expect(storySummary(storyDays([match()])[0])).toEqual(["1 partido en 1 imagen."])
  })

  it("arma el nombre del archivo y el del día", () => {
    expect(storyFileName("argentina-open", DAY, 1, 2)).toBe("cronograma-2027-02-06-argentina-open-1-de-2.jpg")
    expect(storyFileName("argentina-open", DAY, 1, 1)).toBe("cronograma-2027-02-06-argentina-open.jpg")
    expect(storyDayLabel(DAY)).toBe("Sábado 6 de febrero")
  })
})
