import { describe, expect, it } from "vitest"
import { knockoutUpdates, lostKnockoutResults, semifinalSlots, type KnockoutRow } from "../semifinalSlots"

const row = (id: string, a: string | null, b: string | null, winner: string | null = null): KnockoutRow => ({
  id,
  phase: id === "f" ? "final" : "semifinal",
  participant_1_id: a,
  participant_2_id: b,
  winner_participant_id: winner,
  score: winner ? "6-4 6-2" : null,
})
const before = semifinalSlots(["a1", "a2"], ["b1", "b2"])
const keep = { fillEmpty: false }

describe("semifinalSlots", () => {
  it("cruza los primeros con los segundos de la otra zona", () => {
    expect(before).toEqual([["a1", "b2"], ["b1", "a2"]])
  })
})

describe("knockoutUpdates", () => {
  const assigned = [row("s1", "a1", "b2"), row("s2", "b1", "a2")]

  it("si pasan los mismos no cambia nada", () => {
    expect(knockoutUpdates(assigned, row("f", null, null), before, before, keep)).toEqual([])
  })

  it("si cambia el segundo de una zona, cambia solo ese lugar", () => {
    const after = semifinalSlots(["a1", "a3"], ["b1", "b2"])
    expect(knockoutUpdates(assigned, null, before, after, keep)).toEqual([
      { id: "s2", participant_1_id: "b1", participant_2_id: "a3", clearResult: false },
    ])
  })

  it("si la zona queda empatada, el lugar se vacía", () => {
    const after = semifinalSlots([null, null], ["b1", "b2"])
    expect(knockoutUpdates(assigned, null, before, after, keep).map((u) => [u.participant_1_id, u.participant_2_id])).toEqual([
      [null, "b2"],
      ["b1", null],
    ])
  })

  it("no toca a quien se puso a mano, y no lo repite en otro lugar", () => {
    const manual = [row("s1", "a1", "b2"), row("s2", "b1", "a3")]
    expect(knockoutUpdates(manual, null, before, semifinalSlots(["a1", "a4"], ["b1", "b2"]), keep)).toEqual([])
    const [update] = knockoutUpdates(manual, null, before, semifinalSlots(["a3", "a1"], ["b1", "b2"]), keep)
    expect(update).toMatchObject({ id: "s1", participant_1_id: null, participant_2_id: "b2" })
  })

  it("los lugares vacíos se ocupan solo si se pide", () => {
    const empty = [row("s1", null, null), row("s2", null, null)]
    expect(knockoutUpdates(empty, null, before, before, keep)).toEqual([])
    expect(knockoutUpdates(empty, null, before, before, { fillEmpty: true })).toHaveLength(2)
    // Con una zona sin definir, sus lugares siguen vacíos.
    const half = semifinalSlots(["a1", null], ["b1", "b2"])
    expect(knockoutUpdates(empty, null, half, half, { fillEmpty: true }).at(-1)).toMatchObject({ participant_1_id: "b1", participant_2_id: null })
  })

  it("una semifinal jugada que cambia pierde su resultado, y su ganador sale de la final", () => {
    const playedSemis = [row("s1", "a1", "b2", "a1"), row("s2", "b1", "a2", "b1")]
    const final = row("f", "a1", "b1", "b1")
    const updates = knockoutUpdates(playedSemis, final, before, semifinalSlots(["a3", "a2"], ["b1", "b2"]), keep)
    expect(updates).toEqual([
      { id: "s1", participant_1_id: "a3", participant_2_id: "b2", clearResult: true },
      { id: "f", participant_1_id: null, participant_2_id: "b1", clearResult: true },
    ])
    expect(lostKnockoutResults(updates, playedSemis, final, (id) => id.toUpperCase())).toEqual([
      "Semifinal 1: A1 y B2, 6-4 6-2",
      "Final: A1 y B1, 6-4 6-2",
    ])
  })
})
