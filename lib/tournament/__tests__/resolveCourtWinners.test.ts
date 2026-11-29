import { describe, it, expect } from "vitest"
import { resolveCourtWinnersFromScores, type CourtScoreInput } from "../resolveCourtWinners"
import { normalizeScore } from "../parseScore"
import { aggregateSeriesMatches } from "../calculateCourtMatchResult"

const teams = { homeTeamId: "H", awayTeamId: "A" }
const court = (over: Partial<CourtScoreInput> = {}): CourtScoreInput => ({
  courtNumber: 1,
  score: "6-3 6-4",
  winnerTeamId: "H",
  isWalkover: false,
  ...over,
})
const winners = (r: ReturnType<typeof resolveCourtWinnersFromScores>) => (r.ok ? r.courts.map((c) => c.winnerTeamId) : null)

describe("resolveCourtWinnersFromScores", () => {
  it("score a favor del local con el local elegido: ok", () => {
    expect(winners(resolveCourtWinnersFromScores([court()], teams))).toEqual(["H"])
  })

  it("score a favor del visitante con el visitante elegido: ok", () => {
    expect(winners(resolveCourtWinnersFromScores([court({ score: "3-6 2-6", winnerTeamId: "A" })], teams))).toEqual(["A"])
  })

  it("tercer set: gana quien gana 2 sets (7-6 y 6-7)", () => {
    expect(winners(resolveCourtWinnersFromScores([court({ score: "6-4 3-6 7-6", winnerTeamId: "H" })], teams))).toEqual(["H"])
    expect(winners(resolveCourtWinnersFromScores([court({ score: "6-4 3-6 6-7", winnerTeamId: "A" })], teams))).toEqual(["A"])
  })

  it("ganador que contradice el score: rechaza y dice qué cancha y por qué", () => {
    const r = resolveCourtWinnersFromScores([court({ courtNumber: 2, winnerTeamId: "A" })], teams)
    expect(r.ok).toBe(false)
    if (!r.ok) {
      expect(r.error).toContain("Cancha 2")
      expect(r.error).toContain("6-3 6-4")
      expect(r.error).toContain("local")
    }
    const r2 = resolveCourtWinnersFromScores([court({ score: "3-6 2-6", winnerTeamId: "H" })], teams)
    expect(r2.ok).toBe(false)
    if (!r2.ok) expect(r2.error).toContain("visitante")
  })

  it("sin ganador elegido, lo completa desde el score", () => {
    expect(winners(resolveCourtWinnersFromScores([court({ winnerTeamId: null, score: "4-6 3-6" })], teams))).toEqual(["A"])
  })

  it("no cambia el resto de los campos de la cancha", () => {
    const input = { ...court({ winnerTeamId: null }), homePlayer1Id: "p1" }
    const r = resolveCourtWinnersFromScores([input], teams)
    expect(r.ok && r.courts[0]).toMatchObject({ homePlayer1Id: "p1", winnerTeamId: "H", score: "6-3 6-4" })
  })

  it("sets raros pero interpretables (7-4) entran: se avisa, no se bloquea", () => {
    expect(winners(resolveCourtWinnersFromScores([court({ score: "7-6 7-4", winnerTeamId: "H" })], teams))).toEqual(["H"])
  })

  it("score ilegible que no es W.O.: rechaza con la cancha", () => {
    for (const score of ["6-3", "abc", "6-3 6-4 6-2", "6-3 6-6", "W.O."]) {
      const r = resolveCourtWinnersFromScores([court({ courtNumber: 3, score })], teams)
      expect(r.ok, score).toBe(false)
      if (!r.ok) {
        expect(r.error, score).toContain("Cancha 3")
        expect(r.error, score).toContain("W.O.")
      }
    }
  })

  it("1 set a 1 sin tercer set: no define ganador", () => {
    const r = resolveCourtWinnersFromScores([court({ score: "6-3 3-6" })], teams)
    expect(r).toEqual({ ok: false, error: expect.stringContaining("falta el tercer set") })
  })

  it("W.O. de cancha: se acepta aunque el score sea ilegible, y se conserva el ganador", () => {
    const r = resolveCourtWinnersFromScores([court({ courtNumber: 3, score: "W.O.", isWalkover: true, winnerTeamId: "A" })], teams)
    expect(winners(r)).toEqual(["A"])
  })

  it("score vacío: se deja como viene (con o sin ganador elegido)", () => {
    const r = resolveCourtWinnersFromScores(
      [court({ courtNumber: 1, score: "", winnerTeamId: "H" }), court({ courtNumber: 2, score: null, winnerTeamId: null }), court({ courtNumber: 3, score: "  " })],
      teams,
    )
    expect(winners(r)).toEqual(["H", null, "H"])
  })

  it("W.O. general: no mira las canchas", () => {
    const r = resolveCourtWinnersFromScores([court({ score: "basura", winnerTeamId: "A" })], teams, { isGeneralWalkover: true })
    expect(winners(r)).toEqual(["A"])
  })

  it("con varias canchas, rechaza la primera que no cierra", () => {
    const r = resolveCourtWinnersFromScores(
      [court({ courtNumber: 1 }), court({ courtNumber: 2, winnerTeamId: "A" }), court({ courtNumber: 3, score: "x" })],
      teams,
    )
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toContain("Cancha 2")
  })
})

describe("score normalizado", () => {
  const scoreOf = (r: ReturnType<typeof resolveCourtWinnersFromScores>) => (r.ok ? r.courts[0].score : null)

  it("normalizeScore acomoda guion largo, raya, coma y punto y coma", () => {
    expect(normalizeScore("6–3 6—4")).toBe("6-3 6-4")
    expect(normalizeScore("6-3, 6-4")).toBe("6-3 6-4")
    expect(normalizeScore("6-3;6-4")).toBe("6-3 6-4")
    expect(normalizeScore("  6-4,3-6;  7-6 ")).toBe("6-4 3-6 7-6")
    expect(normalizeScore("6-3 6-4")).toBe("6-3 6-4")
  })

  it("acepta y guarda el score normalizado", () => {
    expect(scoreOf(resolveCourtWinnersFromScores([court({ score: "6–3, 6—4" })], teams))).toBe("6-3 6-4")
    expect(scoreOf(resolveCourtWinnersFromScores([court({ score: "3–6;6–4,6-7", winnerTeamId: "A" })], teams))).toBe("3-6 6-4 6-7")
  })

  it("no acepta formatos nuevos: super tie-break y 1-1 siguen rechazados", () => {
    expect(resolveCourtWinnersFromScores([court({ score: "6-4 3-6 10-8" })], teams).ok).toBe(false)
    expect(resolveCourtWinnersFromScores([court({ score: "6–4, 3–6" })], teams).ok).toBe(false)
    expect(resolveCourtWinnersFromScores([court({ score: "6 a 3 6 a 4" })], teams).ok).toBe(false)
  })

  it("la tabla lee igual el score normalizado", () => {
    const r = resolveCourtWinnersFromScores([court({ score: "6–3, 7—5" })], teams)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const agg = aggregateSeriesMatches([{ score: r.courts[0].score ?? undefined, is_court_walkover: false, winner_team_id: "H" }], "H")
    expect(agg).toMatchObject({ home_courts: 1, away_courts: 0, home_sets: 2, home_games: 13, away_games: 8 })
  })
})
