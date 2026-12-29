import { describe, expect, it } from "vitest"
import { CIRCUITO_FORMAT_SPEC } from "../formatSpec"
import { generateBracket } from "../generateBracket"
import { repechajeSyncState } from "../repechajeSync"
import type { BracketSlotMatch } from "../syncBracketSlots"
import { emptyRepechaje, participants, play, sync, toRows } from "./bracketTestUtils"

const NONE = new Set<string>()
const ps = participants(8)

function draw(): BracketSlotMatch[] {
  const main = toRows(generateBracket(ps, CIRCUITO_FORMAT_SPEC), "main")
  return sync("single_elimination", ps, [...main, ...emptyRepechaje(main)])
}
const state = (matches: BracketSlotMatch[]) =>
  repechajeSyncState("single_elimination", ps, matches, NONE, CIRCUITO_FORMAT_SPEC)
const playFirst = (matches: BracketSlotMatch[]) =>
  play(matches, "main-1-0", matches.find((m) => m.id === "main-1-0")!.participantAId!)

describe("repechajeSyncState", () => {
  it("cuadro recién armado y sincronizado: al día", () => {
    expect(state(draw())).toBe("up_to_date")
  })

  it("resultado cargado sin sincronizar: desactualizado; sincronizado: al día", () => {
    const played = playFirst(draw())
    expect(state(played)).toBe("outdated")
    expect(state(sync("single_elimination", ps, played))).toBe("up_to_date")
  })

  it("sin filas de repechaje, o con otra forma pero sin resultados: desactualizado", () => {
    const matches = draw()
    expect(state(matches.filter((m) => m.bracket === "main"))).toBe("outdated")
    expect(state(matches.filter((m) => m.id !== "repechaje-2-0"))).toBe("outdated")
  })

  it("otra forma y ya con resultados: hay que rehacerlo", () => {
    const matches = draw()
      .filter((m) => m.id !== "repechaje-2-0")
      .map((m) =>
        m.id === "repechaje-1-0"
          ? { ...m, participantAId: "p1", participantBId: "p2", winnerId: "p1", score: "6-0 6-0" }
          : m,
      )
    expect(state(matches)).toBe("needs_rebuild")
  })

  it("cuadro que no armó el panel: import histórico", () => {
    expect(state(draw().filter((m) => m.id !== "main-3-0"))).toBe("historical_import")
  })

  it("los formatos sin repechaje no tienen nada que actualizar", () => {
    expect(repechajeSyncState("round_robin_pure", ps, [], NONE, CIRCUITO_FORMAT_SPEC)).toBe("up_to_date")
    expect(repechajeSyncState(null, ps, [], NONE, CIRCUITO_FORMAT_SPEC)).toBe("up_to_date")
  })
})
