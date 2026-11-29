import { describe, it, expect } from "vitest"
import { validateFinalists, validatePlayoffTeamIds, type SemifinalResultRow } from "../validatePlayoffTeams"

const A = "11111111-1111-4111-8111-111111111111"
const B = "22222222-2222-4222-8222-222222222222"
const C = "33333333-3333-4333-8333-333333333333"
const D = "44444444-4444-4444-8444-444444444444"

const semis: SemifinalResultRow[] = [
  { home_team_id: A, away_team_id: B, winner_team_id: A, status: "completed" },
  { home_team_id: C, away_team_id: D, winner_team_id: D, status: "walkover" },
]

describe("validatePlayoffTeamIds", () => {
  it("acepta dos uuid distintos", () => {
    expect(validatePlayoffTeamIds(A, B)).toBeNull()
  })
  it("rechaza ids que no son uuid (también los que romperían un filtro .or)", () => {
    expect(validatePlayoffTeamIds("x", B)).not.toBeNull()
    expect(validatePlayoffTeamIds(A, `${B},home_team_id.neq.${C}`)).not.toBeNull()
    expect(validatePlayoffTeamIds(A, "")).not.toBeNull()
  })
  it("rechaza el mismo equipo de los dos lados", () => {
    expect(validatePlayoffTeamIds(A, A)).toBe("Elegí dos equipos distintos.")
  })
})

describe("validateFinalists", () => {
  it("final: los ganadores de las semis, en cualquier orden", () => {
    expect(validateFinalists("final", A, D, semis)).toBeNull()
    expect(validateFinalists("final", D, A, semis)).toBeNull()
  })
  it("final: rechaza a un perdedor de semi", () => {
    expect(validateFinalists("final", A, B, semis)).toMatch(/ganadores/)
    expect(validateFinalists("final", C, D, semis)).toMatch(/ganadores/)
  })
  it("3.er puesto: los perdedores de las semis", () => {
    expect(validateFinalists("third_place", B, C, semis)).toBeNull()
    expect(validateFinalists("third_place", A, D, semis)).toMatch(/perdedores/)
  })
  it("exige las dos semis cargadas", () => {
    expect(validateFinalists("final", A, D, [semis[0]])).toMatch(/dos semifinales/)
    expect(
      validateFinalists("final", A, D, [semis[0], { ...semis[1], winner_team_id: null, status: "scheduled" }]),
    ).toMatch(/dos semifinales/)
    expect(validateFinalists("final", A, D, [])).toMatch(/dos semifinales/)
  })
  it("más de dos semis jugadas: mensaje específico (final y 3.er puesto)", () => {
    const extra: SemifinalResultRow = { home_team_id: A, away_team_id: C, winner_team_id: C, status: "completed" }
    for (const phase of ["final", "third_place"] as const) {
      const msg = validateFinalists(phase, A, D, [...semis, extra])
      expect(msg).toMatch(/más de dos semifinales/)
      expect(msg).not.toMatch(/Cargá primero/)
    }
  })
})
