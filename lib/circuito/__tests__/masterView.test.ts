import { describe, expect, it } from "vitest"
import type { MmCategory, MmKnockoutMatch, MmMatch, MmParticipant, MmZone } from "@/lib/mid-master/types"
import type { AnnualRanking } from "../buildAnnualRanking"
import { displayWidthEm } from "../displayText"
import type { RankedCategory } from "../fixedCategories"
import { venueList } from "../venues"
import {
  buildMasterCategoryPage,
  buildMasterLanding,
  masterChampionWord,
  provisionalCategories,
  provisionalQualifiers,
  type MasterEdition,
} from "../masterView"

const VENUES = venueList([{ id: "ducilo", name: "Ducilo", address: "Calle 151 esquina 5", mapUrl: "https://mapa.test/ducilo" }])
const edition: MasterEdition = { name: "Final Master", year: 2026, status: "active" }

const row = (participantId: string, i: number) => ({
  participantId,
  position: i + 1,
  played: 0,
  won: 0,
  lost: 0,
  setsWon: 0,
  setsLost: 0,
  gamesDiff: 0,
  advances: i < 2,
})
const zone = (name: string, participants: MmParticipant[], matches: MmMatch[] = []) =>
  ({ id: name, name, participants, matches, standings: participants.map((p, i) => row(p.id, i)) }) as unknown as MmZone

const ko = (id: string, over: Partial<MmKnockoutMatch> = {}): MmKnockoutMatch => ({
  id,
  phase: id === "f" ? "final" : "semifinal",
  label: id,
  participantALabel: "x",
  participantBLabel: "x",
  status: "pending",
  ...over,
})
const people = (from: number, n: number): MmParticipant[] =>
  Array.from({ length: n }, (_, i) => ({ id: `p${from + i}`, displayName: `Apellido${from + i} Nombre`, seed: from + i }))

function category(over: Partial<MmCategory> = {}, final: Partial<MmKnockoutMatch> = {}): MmCategory {
  return {
    id: "c",
    slug: "caballeros-primera-single",
    name: "Caballeros Primera",
    type: "singles",
    zones: [zone("Zona A", people(1, 4)), zone("Zona B", people(5, 4))],
    knockout: { semifinal1: ko("s1"), semifinal2: ko("s2"), final: ko("f", final) },
    ...over,
  } as MmCategory
}
const doubles = (a: MmParticipant[], b: MmParticipant[] = []) =>
  category({ slug: "d", name: "Damas Segunda", type: "doubles", zones: [zone("Zona A", a), zone("Zona B", b)] })

describe("página de una edición", () => {
  it("clasificados: los inscriptos guardados, por su puesto, con el campeón marcado", () => {
    const zones: MmCategory["zones"] = [zone("Zona A", [people(4, 1)[0], ...people(1, 1)]), zone("Zona B", people(2, 2))]
    const { qualifiers } = buildMasterLanding(edition, [category({ zones }, { winnerId: "p3" })])
    expect(qualifiers[0].rows.map((r) => [r.position, r.id, r.mark])).toEqual([
      [1, "p1", null],
      [2, "p2", null],
      [3, "p3", "Campeón"],
      [4, "p4", null],
    ])
  })

  it("cada clasificado trae el ancho del nombre completo y el de su palabra más larga", () => {
    const zones: MmCategory["zones"] = [zone("Zona A", [{ id: "x", displayName: "Guayacán Oriana", seed: 1 }]), zone("Zona B", [])]
    const [row] = buildMasterLanding(edition, [category({ zones })]).qualifiers[0].rows
    expect(row.widthEm).toBe(displayWidthEm("Guayacán Oriana"))
    expect(row.longestWordEm).toBe(displayWidthEm("Guayacán"))
  })

  it("sin todos los puestos guardados no se inventa un número: orden de las zonas", () => {
    const zones: MmCategory["zones"] = [zone("Zona A", [{ id: "x", displayName: "X" }, ...people(1, 1)]), zone("Zona B", people(2, 1))]
    const { rows } = buildMasterLanding(edition, [category({ zones })]).qualifiers[0]
    expect(rows.map((r) => [r.position, r.id])).toEqual([[null, "x"], [null, "p1"], [null, "p2"]])
  })

  it("datos: estado, totales y el día de las finales solo si es el mismo para todas", () => {
    const pair = doubles([{ id: "a", displayName: "A / B", seed: 1 }])
    const on = (scheduledDate?: string) => category({}, { scheduledDate })
    expect(buildMasterLanding(edition, [on("2026-12-08"), on("2026-12-08")]).facts).toEqual([
      "En juego, 2026",
      "Finales: 8 de diciembre de 2026",
      "2 categorías, 16 jugadores",
    ])
    expect(buildMasterLanding(edition, [on("2026-12-08"), on("2026-12-09")]).facts).toHaveLength(2)
    expect(buildMasterLanding(edition, [on("2026-12-08"), on()]).facts).toHaveLength(2)
    expect(buildMasterLanding(edition, [pair]).facts).toEqual(["En juego, 2026", "1 categoría, 1 pareja"])
    expect(buildMasterLanding(edition, []).facts).toEqual(["En juego, 2026"])
  })

  it("cada cuadro describe sus zonas reales", () => {
    const seven = category({ zones: [zone("Zona A", people(1, 3)), zone("Zona B", people(4, 4))] })
    expect(buildMasterLanding(edition, [category(), seven]).rows.map((r) => r.detail)).toEqual([
      "2 zonas de 4 jugadores",
      "2 zonas de jugadores (3 y 4)",
    ])
  })

  it("campeón, campeona o campeones", () => {
    expect(masterChampionWord({ name: "Damas Primera", type: "singles" })).toBe("Campeona")
    expect(masterChampionWord({ name: "Damas Primera", type: "doubles" })).toBe("Campeones")
    expect(masterChampionWord({ name: "Caballeros Primera", type: "singles" })).toBe("Campeón")
  })
})

describe("página de una categoría", () => {
  const body = (c: MmCategory) => {
    const { main } = buildMasterCategoryPage(edition, c, VENUES)
    if (main.kind !== "zones") throw new Error(main.kind)
    return main
  }

  it("cruces por definir: de qué zona sale cada uno", () => {
    const { semifinals, final, champion } = body(category())
    const names = [...semifinals, final].map((m) => m!.sides.map((s) => s.name))
    expect(names).toEqual([
      ["1.º de la Zona A", "2.º de la Zona B"],
      ["1.º de la Zona B", "2.º de la Zona A"],
      ["Ganador de la semifinal 1", "Ganador de la semifinal 2"],
    ])
    expect(champion).toEqual({ name: null })
  })

  it("respeta las posiciones calculadas y cierra la zona solo con todo jugado", () => {
    const match = (id: string, over: Partial<MmMatch>): MmMatch => ({
      id,
      participantAId: "p1",
      participantBId: "p2",
      status: "pending",
      ...over,
    })
    const played = match("m1", { status: "played", score: "6-0 6-0", winnerId: "p1" })
    const a = zone("Zona A", people(1, 4), [played, match("m2", { scheduledDate: "2026-12-05", scheduledTime: "18:30" })])
    a.standings.reverse().forEach((r, i) => Object.assign(r, { position: i + 1, advances: i < 2 }))
    const { zones, groups } = body(category({ zones: [a, zone("Zona B", people(5, 4), [played])] }))
    expect(zones[0].rows.map((r) => r.id)).toEqual(["p4", "p3", "p2", "p1"])
    expect(zones.map((z) => z.leader)).toEqual(["open", "closed"])
    expect(zones[0].cut).toEqual({ after: 2, label: "Los dos primeros pasan a semifinales" })
    // Primero lo que falta jugar, con su día, hora y sede.
    expect(groups[0].matches.map((m) => m.id)).toEqual(["m2", "m1"])
    expect(groups[0].matches[0].schedule).toMatchObject({ shortDay: "Sáb 5", time: "18:30", venue: { name: "Parque Tenis" } })
    expect(groups[0].matches[0].story).toContain("Sábado 5 de diciembre, 18:30, en Parque Tenis.")
    expect(groups[0].matches[1].schedule).toBeNull()
  })

  it("semifinales y final programadas sin rivales, en cualquier sede; jugadas, sin horario", () => {
    const when = { scheduledDate: "2026-12-05", venueId: "ducilo" }
    const knockout = { semifinal1: ko("s1", when), semifinal2: ko("s2", { venueId: "ducilo" }), final: ko("f", { ...when, scheduledTime: "09:00" }) }
    const { semifinals, final } = body(category({ knockout }))
    expect(semifinals.map((m) => m.schedule && [m.schedule.shortDay, m.schedule.time, m.schedule.venue?.name])).toEqual([["Sáb 5", null, "Ducilo"], null])
    expect(final!.story).toBe("Ganador de la semifinal 1 contra Ganador de la semifinal 2. Sábado 5 de diciembre, 9:00, en Ducilo.")
    const played = { ...when, participantAId: "p1", participantBId: "p2", status: "played" as const, score: "6-0 6-0", winnerId: "p1" }
    expect(body(category({}, played)).final!.schedule).toBeNull()
  })

  it("dobles: apellidos, sin perder al compañero a confirmar ni un nombre sin separar", () => {
    const c = doubles([
      { id: "a", displayName: "Tala Ana / Ceibo Eva" },
      { id: "b", displayName: "Lenga Sol / A confirmar" },
      { id: "c", displayName: "Ombú Pía" },
    ])
    expect(body(c).zones[0].rows.map((r) => r.name)).toEqual(["Tala / Ceibo", "Lenga / A confirmar", "Ombú Pía"])
  })

  it("sin inscriptos: sin sortear", () => {
    const page = buildMasterCategoryPage(edition, category({ zones: [zone("Zona A", []), zone("Zona B", [])] }), VENUES)
    expect(page.main).toEqual({ kind: "not_drawn" })
    expect(page.round).toBeNull()
  })
})

describe("clasificación provisoria", () => {
  const race = (points: number[]): AnnualRanking => ({
    tournaments: [],
    entries: points.map((p, i) => ({
      playerId: `p${i + 1}`,
      playerName: `Jugador ${i + 1}`,
      points: p,
      tournamentsPlayed: 1,
      tournamentsWon: 0,
      pointsByEdition: {},
    })),
  })
  const single = { slug: "caballeros-primera-single", name: "Caballeros Primera", type: "single" } as RankedCategory
  const pairs = { slug: "caballeros-primera-dobles", name: "Caballeros Primera", type: "dobles" } as RankedCategory

  const today = (year: number) =>
    `Puestos de hoy en la Carrera ${year}, que suma hasta el último torneo antes del Master. La lista definitiva la publica el organizador.`

  it("los 8 primeros de la Carrera", () => {
    const { rows, notes } = provisionalQualifiers(single, race([100, 90, 80, 70, 60, 50, 40, 30, 20]), 2026)
    expect(rows.map((r) => r.position)).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    expect(rows.every((r) => r.mark === null)).toBe(true)
    expect(notes).toEqual([today(2026)])
  })

  it("empate en el corte (OQ-75): van todos los empatados y lo define el organizador", () => {
    const { rows, notes } = provisionalQualifiers(single, race([100, 90, 80, 70, 60, 50, 40, 30, 30, 10]), 2026)
    expect(rows).toHaveLength(9)
    expect(rows.filter((r) => r.mark === "A definir").map((r) => r.position)).toEqual([8, 8])
    expect(notes).toEqual(["Empate en el puesto 8: lo define el organizador.", today(2026)])
  })

  it("dobles (OQ-64): 8 jugadores, no parejas, y cada uno elige la suya", () => {
    const { rows, notes } = provisionalQualifiers(pairs, race([100, 90, 80, 70, 60, 50, 40, 30, 20]), 2027)
    expect(rows).toHaveLength(8)
    expect(rows.every((r) => r.parts.length === 1)).toBe(true)
    expect(notes).toEqual(["Cada clasificado elige su pareja.", today(2027)])
  })

  it("en 2027 ya no queda ningún aviso de algo sin definir", () => {
    expect(provisionalQualifiers(single, race([10]), 2027).notes).toEqual([today(2027)])
    expect(provisionalQualifiers(single, race([]), 2027).notes).toEqual(["Nadie sumó puntos todavía en 2027."])
  })

  it("categorías (OQ-74): las 10 del Final Master en 2026, todas las jugadas desde 2027", () => {
    const list = [single, { slug: "inventada-single", name: "Inventada", type: "single" } as RankedCategory]
    expect(provisionalCategories(list, 2026).map((c) => c.slug)).not.toContain("inventada-single")
    expect(provisionalCategories(list, 2027)).toHaveLength(2)
  })
})

describe("empate de zona a definir, desde 2027 (S5)", () => {
  const edition2027: MasterEdition = { name: "Final Master", year: 2027, status: "active" }
  const done = (id: string, a: string, b: string): MmMatch => ({ id, participantAId: a, participantBId: b, status: "played", winnerId: a, score: "6-4 6-4" })
  const tied = (
    pendingTie: string[] | undefined,
    advancing: number,
    semi: Partial<MmKnockoutMatch> = {},
    pendingScore?: string[],
  ) => {
    const zoneA = zone("Zona A", people(1, 4), [done("m1", "p1", "p2")])
    const zones: MmCategory["zones"] = [
      { ...zoneA, pendingTie, pendingScore, standings: zoneA.standings.map((r, i) => ({ ...r, advances: i < advancing })) },
      zone("Zona B", people(5, 4), [done("m2", "p5", "p6")]),
    ]
    const page = buildMasterCategoryPage(
      edition2027,
      category({ zones, knockout: { semifinal1: ko("s1", semi), semifinal2: ko("s2"), final: ko("f") } }),
      VENUES,
    )
    if (page.main.kind !== "zones") throw new Error("sin zonas")
    return { ...page.main, round: page.round }
  }

  it("en el primero: ni primero destacado ni clasificados, y los lugares lo dicen", () => {
    const { zones, semifinals, round } = tied(["p1", "p2", "p3"], 0)
    expect(zones[0]).toMatchObject({ leader: null, cut: { after: 3, label: "Empate, a definir" } })
    expect(zones[1]).toMatchObject({ leader: "closed", cut: { after: 2, label: "Los dos primeros pasan a semifinales" } })
    expect(semifinals.map((m) => m.sides.map((s) => s.name))).toEqual([
      ["Empate en la Zona A, a definir", "2.º de la Zona B"],
      ["1.º de la Zona B", "Empate en la Zona A, a definir"],
    ])
    expect(round).toBe("Zonas")
  })

  it("en el segundo: el primero ya pasó", () => {
    const { zones, semifinals } = tied(["p2", "p3", "p4"], 1)
    expect(zones[0]).toMatchObject({ leader: "closed", cut: { after: 4, label: "Empate, a definir" } })
    expect(semifinals.map((m) => m.sides.map((s) => s.name))).toEqual([
      ["1.º de la Zona A", "2.º de la Zona B"],
      ["1.º de la Zona B", "Empate en la Zona A, a definir"],
    ])
  })

  it("un lugar cargado con alguien del empate no se muestra; si ya jugó, sí", () => {
    const names = { participantAId: "p1", participantALabel: "Apellido1 Nombre", participantBId: "p6", participantBLabel: "Apellido6 Nombre" }
    expect(tied(["p1", "p2", "p3"], 0, names).semifinals[0].sides.map((s) => s.name)).toEqual([
      "Empate en la Zona A, a definir",
      "Apellido6 Nombre",
    ])
    const played = tied(["p1", "p2", "p3"], 0, { ...names, status: "played", winnerId: "p1", score: "6-2 6-2" })
    expect(played.semifinals[0].sides[0].name).toBe("Apellido1 Nombre")
    expect(played.zones[0].cut).toBeNull()
  })

  it("un marcador que no se puede contar: sin puestos, sin primero destacado y todavía en zonas", () => {
    const first = tied(undefined, 0, {}, ["p1", "p2", "p3"])
    expect(first.zones[0].rows.map((r) => r.position)).toEqual([null, null, null, 4])
    expect(first.zones[0]).toMatchObject({ leader: null, cut: null })
    expect(first.zones[1]).toMatchObject({ leader: "closed" })
    expect(first.round).toBe("Zonas")

    const second = tied(undefined, 1, {}, ["p2", "p3"])
    expect(second.zones[0].rows.map((r) => r.position)).toEqual([1, null, null, 4])
    expect(second.zones[0]).toMatchObject({ leader: "closed", cut: null })
  })

  it("sin empate queda como siempre", () => {
    const { zones, round } = tied(undefined, 2)
    expect(zones[0]).toMatchObject({ leader: "closed", cut: { after: 2, label: "Los dos primeros pasan a semifinales" } })
    expect(round).toBe("Semifinales")
  })
})
