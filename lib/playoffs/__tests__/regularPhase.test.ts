import { describe, it, expect } from "vitest"
import { bracketSubtitle, isRegularPhaseComplete, isRegularPhaseCompleteForRounds, showTeamNames } from "../regularPhase"

const round = (phase: string, ...statuses: string[]) => ({ phase, series: statuses.map((status) => ({ status })) })

describe("isRegularPhaseComplete", () => {
  it("sin rondas o sin series regulares no está completa", () => {
    expect(isRegularPhaseComplete([])).toBe(false)
    expect(isRegularPhaseComplete([round("regular")])).toBe(false)
    expect(isRegularPhaseComplete([round("quarterfinal", "completed")])).toBe(false)
  })
  it("completa cuando todas están jugadas o con walkover", () => {
    expect(isRegularPhaseComplete([round("regular", "completed", "walkover"), round("regular", "completed")])).toBe(true)
  })
  it("una serie pendiente, reprogramada o en juego la deja incompleta", () => {
    for (const status of ["scheduled", "rescheduled", "in_progress"]) {
      expect(isRegularPhaseComplete([round("regular", "completed", status)])).toBe(false)
    }
  })
  it("una serie cancelada cuenta como terminada (OQ-V3-03)", () => {
    expect(isRegularPhaseComplete([round("regular", "completed", "cancelled")])).toBe(true)
    expect(isRegularPhaseComplete([round("regular", "cancelled", "scheduled")])).toBe(false)
    expect(isRegularPhaseComplete([round("regular", "cancelled", "cancelled")])).toBe(true)
  })
  it("las series de playoffs no cuentan", () => {
    expect(isRegularPhaseComplete([round("regular", "completed"), round("semifinal", "scheduled")])).toBe(true)
  })
})

describe("showTeamNames", () => {
  it("nombres solo si la regular terminó, aunque el cruce ya tenga serie", () => {
    expect(showTeamNames(false, false)).toBe(false)
    expect(showTeamNames(true, false)).toBe(true)
    expect(showTeamNames(false, true)).toBe(false)
    expect(showTeamNames(true, true)).toBe(true)
  })
})

describe("bracketSubtitle", () => {
  it("según fase regular y si el cuadro es provisorio", () => {
    expect(bracketSubtitle(true, false)).toBe("Los equipos se confirman al terminar la fase regular")
    expect(bracketSubtitle(true, true)).toBe("Con las posiciones actuales provisorias")
    expect(bracketSubtitle(false, false)).toBe("Cuadro final")
  })
})

describe("isRegularPhaseCompleteForRounds", () => {
  const r = (...statuses: string[]) => ({ series: statuses.map((status) => ({ status })) })
  it("sin series no está completa", () => {
    expect(isRegularPhaseCompleteForRounds([])).toBe(false)
    expect(isRegularPhaseCompleteForRounds([r()])).toBe(false)
  })
  it("completa con series jugadas, walkover o canceladas", () => {
    expect(isRegularPhaseCompleteForRounds([r("completed", "walkover"), r("cancelled")])).toBe(true)
  })
  it("una pendiente la deja incompleta", () => {
    expect(isRegularPhaseCompleteForRounds([r("completed"), r("scheduled")])).toBe(false)
  })
})
