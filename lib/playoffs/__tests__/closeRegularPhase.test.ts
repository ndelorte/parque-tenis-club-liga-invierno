import { describe, it, expect } from "vitest"
import { CLOSE_ALREADY_DONE, CLOSE_NO_RESULTS, CLOSE_NO_SERIES, planCloseRegularPhase } from "../closeRegularPhase"
import { isRegularPhaseComplete } from "../regularPhase"

const s = (id: string, status: string) => ({ id, status })

describe("planCloseRegularPhase", () => {
  it("cancela las series sin resultado y deja las terminadas", () => {
    const plan = planCloseRegularPhase([
      s("a", "completed"), s("b", "walkover"), s("c", "cancelled"),
      s("d", "scheduled"), s("e", "rescheduled"), s("f", "in_progress"),
    ])
    expect(plan).toEqual({ toCancel: ["d", "e", "f"], withResult: 2, canClose: true, reason: null })
  })

  it("después de cancelar, la fase regular cuenta como completa", () => {
    const series = [s("a", "completed"), s("d", "scheduled")]
    const plan = planCloseRegularPhase(series)
    const after = series.map((x) => (plan.toCancel.includes(x.id) ? { ...x, status: "cancelled" } : x))
    expect(isRegularPhaseComplete([{ phase: "regular", series: after }])).toBe(true)
  })

  it("sin series no se puede cerrar", () => {
    expect(planCloseRegularPhase([])).toMatchObject({ canClose: false, reason: CLOSE_NO_SERIES, toCancel: [] })
  })

  it("sin ningún resultado no se puede cerrar (torneo que no empezó)", () => {
    expect(planCloseRegularPhase([s("a", "scheduled"), s("b", "cancelled")])).toMatchObject({
      canClose: false,
      reason: CLOSE_NO_RESULTS,
    })
  })

  it("si no queda nada sin resultado, no hay qué cerrar", () => {
    expect(planCloseRegularPhase([s("a", "completed"), s("b", "cancelled")])).toMatchObject({
      canClose: false,
      reason: CLOSE_ALREADY_DONE,
      toCancel: [],
    })
  })
})
