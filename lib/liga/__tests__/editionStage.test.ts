import { describe, expect, it } from "vitest"
import { areTeamsPublic, getEditionStage, isCategoryPublic, roundsHaveSeries } from "../editionStage"

const active = (open: boolean) => ({ status: "active" as const, registration_open: open })

describe("getEditionStage", () => {
  it("inscripción abierta → registration, haya o no series", () => {
    expect(getEditionStage(active(true), false)).toBe("registration")
    expect(getEditionStage(active(true), true)).toBe("registration")
  })
  it("cerrada sin series → drawing", () => {
    expect(getEditionStage(active(false), false)).toBe("drawing")
  })
  it("cerrada con series → playing", () => {
    expect(getEditionStage(active(false), true)).toBe("playing")
  })
  it("cerrada por fecha con el flag tildado → drawing, haya o no series (no publica sola)", () => {
    expect(getEditionStage(active(true), false, false)).toBe("drawing")
    expect(getEditionStage(active(true), true, false)).toBe("drawing")
  })
  it("flag destildado: la inscripción efectiva no cambia nada", () => {
    expect(getEditionStage(active(false), true, false)).toBe("playing")
    expect(getEditionStage(active(false), false, false)).toBe("drawing")
  })
  it("finished siempre finished", () => {
    expect(getEditionStage({ status: "finished", registration_open: false }, false)).toBe("finished")
    expect(getEditionStage({ status: "finished", registration_open: true }, true)).toBe("finished")
  })
})

describe("areTeamsPublic", () => {
  it("edición activa: desde que se cierra la inscripción, haya o no series", () => {
    expect(areTeamsPublic(active(true))).toBe(false)
    expect(areTeamsPublic(active(false))).toBe(true)
  })
  it("edición próxima: nunca", () => {
    expect(areTeamsPublic({ status: "upcoming", registration_open: false })).toBe(false)
    expect(areTeamsPublic({ status: "upcoming", registration_open: true })).toBe(false)
  })
  it("ediciones finalizadas se ven siempre", () => {
    expect(areTeamsPublic({ status: "finished", registration_open: false })).toBe(true)
    expect(areTeamsPublic({ status: "finished", registration_open: undefined })).toBe(true)
  })
})

describe("isCategoryPublic", () => {
  it("edición activa: solo con inscripción cerrada y series", () => {
    expect(isCategoryPublic(active(true), true)).toBe(false)
    expect(isCategoryPublic(active(false), false)).toBe(false)
    expect(isCategoryPublic(active(false), true)).toBe(true)
  })
  it("ediciones finalizadas se ven siempre igual", () => {
    expect(isCategoryPublic({ status: "finished", registration_open: false }, false)).toBe(true)
  })
})

describe("roundsHaveSeries", () => {
  it("false sin rondas o con rondas vacías", () => {
    expect(roundsHaveSeries([])).toBe(false)
    expect(roundsHaveSeries([{ series: [] }])).toBe(false)
  })
  it("true si alguna ronda tiene series", () => {
    expect(roundsHaveSeries([{ series: [] }, { series: [{}] }])).toBe(true)
  })
})
