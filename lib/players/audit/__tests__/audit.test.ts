import { describe, expect, it } from "vitest"
import { auditCircuito, isCalculableMatch, isUnlinked, isWalkoverCandidate } from "../circuito"
import { auditInterparque } from "../interparque"
import { auditLiga } from "../liga"
import { auditMasters, unlinkedNamesOf } from "../masters"
import { auditPlayers } from "../players"
import { buildReport } from "../report"
import { compareAuditNames, splitPair, suggestPlayer } from "../suggest"
import type { AuditData, CircuitoMatchRow, CircuitoParticipantRow, CourtMatchRow, PlayerRow } from "../types"

const player = (id: string, display_name: string, active = true): PlayerRow => ({ id, display_name, active })

const participant = (id: string, over: Partial<CircuitoParticipantRow> = {}): CircuitoParticipantRow => ({
  id,
  category_id: "c1",
  player_id: `pl-${id}`,
  player_2_id: null,
  display_name: id,
  seed: null,
  ...over,
})

const match = (over: Partial<CircuitoMatchRow> = {}): CircuitoMatchRow => ({
  id: "m1",
  category_id: "c1",
  bracket: "main",
  round_number: 1,
  position: 0,
  zone: null,
  participant_a_id: "a",
  participant_b_id: "b",
  score: "6-4 6-4",
  winner_id: "a",
  is_walkover: false,
  scheduled_date: null,
  ...over,
})

const toConfirm = participant("x", { player_id: null, display_name: "A confirmar" })

describe("participantes sin vincular", () => {
  it("no cuenta un lugar A confirmar", () => {
    expect(isUnlinked(toConfirm)).toBe(false)
    expect(isUnlinked(participant("a", { player_id: null }))).toBe(true)
  })

  it("lo excluye también del total por edición", () => {
    const r = auditCircuito({
      editions: [{ id: "e1", name: "Miami", year: 2026, month: 3 }],
      categories: [{ id: "c1", edition_id: "e1", name: "Dobles", type: "dobles", sort_order: 0 }],
      participants: [toConfirm, participant("a", { player_id: null })],
      matches: [],
    })
    expect(r.byEdition[0]).toMatchObject({ participants: 2, toConfirm: 1, unlinked: 1, missingPartner: 1 })
    expect(r.emptyCategories).toHaveLength(1)
  })
})

describe("candidato a WO", () => {
  it("detecta 6-0 6-0 en cualquiera de los dos lados sin la marca", () => {
    expect(isWalkoverCandidate({ score: "6-0 6-0", is_walkover: false })).toBe(true)
    expect(isWalkoverCandidate({ score: "0-6 0-6", is_walkover: false })).toBe(true)
  })

  it("descarta los ya marcados y otros marcadores", () => {
    expect(isWalkoverCandidate({ score: "6-0 6-0", is_walkover: true })).toBe(false)
    expect(isWalkoverCandidate({ score: "6-0 6-1", is_walkover: false })).toBe(false)
    expect(isWalkoverCandidate({ score: null, is_walkover: false })).toBe(false)
  })
})

describe("sugerencia por nombre", () => {
  const players = [player("1", "Pérez Juan"), player("2", "Gómez Ana"), player("3", "Gómez Luis")]

  it("única", () => {
    expect(suggestPlayer("juan perez", players)).toMatchObject({ result: "unique", basis: "same" })
  })

  it("varias", () => {
    expect(suggestPlayer("Gómez", players)).toMatchObject({ result: "multiple", basis: "word" })
  })

  it("ninguna", () => {
    expect(suggestPlayer("Sosa Pedro", players)).toEqual({ result: "none", basis: null, candidates: [] })
  })

  it("no propone fichas inactivas", () => {
    expect(suggestPlayer("Pérez Juan", [player("1", "Pérez Juan", false)]).result).toBe("none")
  })

  it("las iniciales sueltas no alcanzan para proponer una ficha", () => {
    const conIniciales = [player("1", "Masiero Diana M.A.")]
    for (const name of ["Acosta Martin", "Manuel Abdusetir", "Andrea Muro", "Alonso Martin", "Diana Acosta"]) {
      expect(suggestPlayer(name, conIniciales).result).toBe("none")
    }
    expect(suggestPlayer("Masiero Diana", conIniciales).result).toBe("unique")
    expect(compareAuditNames("N. Gomez", "Nicolas Gomez")).toBe("similar")
  })

  it("separa parejas sin partir apellidos con guion", () => {
    expect(splitPair("Perez-Sosa / Gomez")).toEqual(["Perez-Sosa", "Gomez"])
    expect(splitPair("Perez - Gomez")).toEqual(["Perez", "Gomez"])
  })
})

describe("partido calculable", () => {
  const map = new Map([participant("a"), participant("b")].map((p) => [p.id, p]))

  it("con ganador y todos vinculados", () => {
    expect(isCalculableMatch(match(), map, "single")).toBe(true)
  })

  it("sin ganador, sin vínculo o sin compañero no lo es", () => {
    expect(isCalculableMatch(match({ winner_id: null }), map, "single")).toBe(false)
    expect(isCalculableMatch(match({ participant_b_id: "z" }), map, "single")).toBe(false)
    expect(isCalculableMatch(match(), map, "dobles")).toBe(false)
  })
})

describe("Mid Master", () => {
  it("informa solo la persona de la pareja que falta, sin contar A confirmar", () => {
    const base = { id: "p", category_id: "c", name: "Perez / Gomez" }
    expect(unlinkedNamesOf({ ...base, player_id: "1" }, true)).toEqual(["Gomez"])
    expect(unlinkedNamesOf({ ...base, name: "Perez / A confirmar", player_id: "1" }, true)).toEqual([])
  })

  it("no cuenta los bye como personas ni sus partidos", () => {
    const r = auditMasters({
      editions: [{ id: "e", slug: "mm", name: "Mid Master", year: 2026 }],
      categories: [{ id: "c", edition_id: "e", name: "Single", type: "single" }],
      participants: [
        { id: "a", category_id: "c", name: "A", player_id: "1" },
        { id: "b", category_id: "c", name: "Bye" },
      ],
      matches: [{ id: "m", category_id: "c", participant_1_id: "a", participant_2_id: "b", winner_participant_id: "a", score: null }],
      players: [],
    })
    expect(r.byEdition[0]).toMatchObject({ participants: 1, unlinkedParticipants: 0 })
    expect(r.h2h.total).toBe(0)
  })

  it("cuenta calculables solo con los dos lados vinculados", () => {
    const r = auditMasters({
      editions: [{ id: "e", slug: "mm", name: "Mid Master", year: 2026 }],
      categories: [{ id: "c", edition_id: "e", name: "Single", type: "single" }],
      participants: [
        { id: "a", category_id: "c", name: "A", player_id: "1" },
        { id: "b", category_id: "c", name: "B", player_id: null },
      ],
      matches: [{ id: "m", category_id: "c", participant_1_id: "a", participant_2_id: "b", winner_participant_id: "a", score: "6-1 6-1" }],
      players: [],
    })
    expect(r.h2h).toEqual({ calculable: 0, total: 1 })
  })
})

describe("jugadores, Interparque y Liga", () => {
  it("separa duplicados seguros de parecidos", () => {
    const r = auditPlayers([player("1", "Pérez Juan"), player("2", "Juan Perez", false), player("3", "Gonzalez Martin"), player("4", "Gonzales Martin")])
    expect(r).toMatchObject({ total: 4, active: 3, inactive: 1 })
    expect(r.resolved).toHaveLength(1)
    expect(r.sure).toHaveLength(0)
    expect(r.review).toHaveLength(1)
  })

  it("un parecido no absorbe los seguros ni las iniciales encadenan personas", () => {
    const r = auditPlayers([
      player("1", "Ameal Marina"),
      player("2", "Marina Ameal"),
      player("3", "Ameal Marina M."),
      player("4", "Masiero Diana M.A."),
      player("5", "Alonso Martin"),
      player("6", "Mirando Adrian"),
    ])
    expect(r.sure).toEqual([["Ameal Marina", "Marina Ameal"]])
    expect(r.review).toEqual([["Ameal Marina", "Marina Ameal", "Ameal Marina M."]])
  })

  it("junta a la misma persona entre ediciones de Interparque", () => {
    const r = auditInterparque({
      editions: [{ id: "e1", number: 1 }, { id: "e2", number: 2 }],
      interparquePlayers: [
        { id: "a", edition_id: "e1", first_name: "Juan", last_name: "Pérez" },
        { id: "b", edition_id: "e2", first_name: "juan", last_name: "perez" },
      ],
      matches: [],
      players: [player("1", "Perez Juan")],
    })
    expect(r.people).toHaveLength(1)
    expect(r.people[0]).toMatchObject({ editions: [1, 2], suggestion: { result: "unique" } })
  })

  it("cuenta canchas jugadas con jugadores nulos", () => {
    const court: CourtMatchRow = {
      id: "1", series_id: "s", home_player_1_id: "a", home_player_2_id: "b", away_player_1_id: "c", away_player_2_id: "d",
      score: "6-1 6-1", winner_team_id: "t", is_court_walkover: false,
    }
    const r = auditLiga({
      tournaments: [{ id: "t1", name: "Invierno", season: 2026 }],
      categories: [{ id: "c", tournament_id: "t1" }],
      series: [{ id: "s", category_id: "c" }],
      courts: [court, { ...court, id: "2", away_player_2_id: null }, { ...court, id: "3", score: null, winner_team_id: null }],
    })
    expect(r.byEdition[0]).toMatchObject({ played: 2, missingPlayers: 1 })
    expect(r.h2h).toEqual({ calculable: 1, total: 2 })
  })
})

describe("informe", () => {
  const ok = { rows: [], error: null }
  const data: AuditData = {
    players: ok, circuitoEditions: ok, circuitoCategories: ok, circuitoParticipants: ok, circuitoMatches: ok,
    mmEditions: ok, mmCategories: ok, mmParticipants: { rows: null, error: "permission denied" }, mmMatches: ok,
    interparqueEditions: ok, interparquePlayers: ok, interparqueMatches: ok,
    tournaments: ok, categories: ok, series: ok, courtMatches: ok,
  }

  it("tiene las siete secciones y sigue si una tabla no se puede leer", () => {
    const { markdown } = buildReport(data, "2026-01-01")
    for (let n = 1; n <= 7; n++) expect(markdown).toContain(`## ${n}. `)
    expect(markdown).toContain("No se pudo leer `mid_master_participants`")
    expect(markdown).toContain("| Mid Master / Final Master | no legible |")
  })
})
