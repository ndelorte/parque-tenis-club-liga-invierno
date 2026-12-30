import { describe, expect, it } from "vitest"
import { drawCategory } from "../../__tests__/drawCategory"
import { CIRCUITO_CATEGORIES_2027 } from "../../fixedCategories"
import { categoryOutcome, type LandingCategoryInput } from "../../tournamentLanding"
import { countMonthlyTitles, playersToPromote, type MonthlyTournament } from "../promotion"

const SEGUNDA = "caballeros-segunda-single"
const TERCERA = "caballeros-tercera-single"
const DOBLES = "caballeros-segunda-dobles"
const ALL_PLAYED = 99

// Categoría terminada cuyo campeón son estas fichas.
function wonBy(slug: string, champion: [string | null, string | null], size = 8, year = 2027): LandingCategoryInput {
  const base = CIRCUITO_CATEGORIES_2027.find((c) => c.slug === slug)!
  const category = { ...base, drawSize: size, shownNames: {}, ...drawCategory(size, ALL_PLAYED, 0, { key: slug }) }
  const { championId } = categoryOutcome(category, year)
  expect(championId).not.toBeNull()
  const participants = category.participants.map((p) =>
    p.id === championId ? { ...p, player_id: champion[0], player_2_id: champion[1] } : p,
  )
  return { ...category, participants }
}
const tournament = (year: number, ...categories: LandingCategoryInput[]): MonthlyTournament => ({ year, categories })
const warned = (tournaments: MonthlyTournament[], slug: string, ...players: (string | null)[]) =>
  playersToPromote(countMonthlyTitles(tournaments, 2027), slug, players)

describe("aviso de ascenso", () => {
  it("con 2 títulos del año en la categoría avisa; con 1 no", () => {
    const one = tournament(2027, wonBy(SEGUNDA, ["ana", null]))
    expect(warned([one], SEGUNDA, "ana")).toEqual([])
    expect(warned([one, one], SEGUNDA, "ana", "otra", null)).toEqual(["ana"])
    expect(warned([one, one, one], SEGUNDA, "ana")).toEqual(["ana"])
  })

  it.each([4, 5, 6, 8])("vale el campeón de cualquier formato (%i inscriptos)", (size) => {
    const t = tournament(2027, wonBy(SEGUNDA, ["ana", null], size))
    expect(warned([t, t], SEGUNDA, "ana")).toEqual(["ana"])
  })

  it("no suma títulos de otra categoría ni de otro año", () => {
    const segunda = tournament(2027, wonBy(SEGUNDA, ["ana", null]))
    const tercera = tournament(2027, wonBy(TERCERA, ["ana", null]))
    const lastYear = tournament(2026, wonBy(SEGUNDA, ["ana", null], 8, 2026))
    expect(warned([segunda, tercera, lastYear], SEGUNDA, "ana")).toEqual([])
    expect(warned([segunda, segunda], TERCERA, "ana")).toEqual([])
  })

  it("en dobles el título es de cada jugador, aunque cambie de pareja", () => {
    const tournaments = [
      tournament(2027, wonBy(DOBLES, ["ana", "bea"])),
      tournament(2027, wonBy(DOBLES, ["carla", "ana"])),
    ]
    expect(warned(tournaments, DOBLES, "ana", "bea")).toEqual(["ana"])
    expect(warned(tournaments, DOBLES, "bea", "carla")).toEqual([])
  })

  it("ganar el repechaje no es un título", () => {
    const category = wonBy(SEGUNDA, ["ana", null])
    const consolation = category.participants.find((p) => p.player_id !== "ana")!
    const main = category.matches.filter((m) => m.bracket === "main")
    const repechaje = { ...main[main.length - 1], id: "r1", bracket: "repechaje" as const, round_number: 9, winner_id: consolation.id }
    const t = tournament(2027, { ...category, matches: [...main, repechaje] })
    expect(warned([t, t], SEGUNDA, consolation.player_id, "ana")).toEqual(["ana"])
  })

  it("una categoría sin terminar o un campeón sin ficha vinculada no suman", () => {
    const base = CIRCUITO_CATEGORIES_2027.find((c) => c.slug === SEGUNDA)!
    const playing = { ...base, drawSize: 8, shownNames: {}, ...drawCategory(8, 2, 1, { key: SEGUNDA }) }
    expect(countMonthlyTitles([tournament(2027, playing)], 2027).size).toBe(0)
    const unlinked = tournament(2027, wonBy(SEGUNDA, [null, null]))
    expect(warned([unlinked, unlinked], SEGUNDA, null)).toEqual([])
  })
})
