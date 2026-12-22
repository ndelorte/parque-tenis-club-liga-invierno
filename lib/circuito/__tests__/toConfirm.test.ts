import { describe, it, expect } from "vitest"
import { generateBracket } from "../generateBracket"
import { CIRCUITO_FORMAT_SPEC } from "../formatSpec"
import { calculateRankingPoints } from "../calculateRankingPoints"
import { pointsByPlayer } from "../pointsByPlayer"
import { desiredRepechajeLineCount, repechajeLines, repechajeSources } from "../repechajePlan"
import { computeSlotUpdates } from "../syncBracketSlots"
import {
  isToConfirmParticipant,
  TO_CONFIRM_NAME,
  toConfirmIds,
  walkoverScoreFor,
  winnerSideOverToConfirm,
} from "../toConfirm"
import { apply, emptyRepechaje, get, participants, play, slots, sync, toRows } from "./bracketTestUtils"

describe("inscripto «A confirmar»", () => {
  it("se reconoce por no tener jugadores y llevar el nombre reservado", () => {
    expect(isToConfirmParticipant({ player_id: null, player_2_id: null, display_name: TO_CONFIRM_NAME })).toBe(true)
    // Import de Challonge: sin jugador vinculado pero con su nombre real.
    expect(isToConfirmParticipant({ player_id: null, player_2_id: null, display_name: "Juan Perez" })).toBe(false)
    expect(isToConfirmParticipant({ player_id: "x", player_2_id: null, display_name: TO_CONFIRM_NAME })).toBe(false)
  })

  it("el partido se le da al rival solo si exactamente uno está a confirmar", () => {
    const pending = new Set(["tbc"])
    expect(winnerSideOverToConfirm({ participantAId: "p1", participantBId: "tbc" }, pending)).toBe("A")
    expect(winnerSideOverToConfirm({ participantAId: "tbc", participantBId: "p1" }, pending)).toBe("B")
    expect(winnerSideOverToConfirm({ participantAId: "p1", participantBId: "p2" }, pending)).toBeNull()
    expect(winnerSideOverToConfirm({ participantAId: "tbc", participantBId: null }, pending)).toBeNull()
    expect(winnerSideOverToConfirm({ participantAId: "tbc", participantBId: "tbc2" }, new Set(["tbc", "tbc2"]))).toBeNull()
    expect(walkoverScoreFor("A")).toBe("6-0 6-0")
    expect(walkoverScoreFor("B")).toBe("0-6 0-6")
  })
})

describe("partido dado por ganado al rival de un «A confirmar» (cuadro de 8)", () => {
  // 1ª ronda de 8: 1-8 | 4-5 | 3-6 | 2-7. p8 es el lugar "A confirmar".
  const ps = participants(8)
  const pending = new Set(["p8"])
  const syncAll = (rows: ReturnType<typeof toRows>) => apply(rows, computeSlotUpdates("single_elimination", ps, rows, pending))
  const start = () => {
    const main = sync("single_elimination", ps, toRows(generateBracket(ps, CIRCUITO_FORMAT_SPEC), "main"))
    return syncAll([...main, ...emptyRepechaje(main)])
  }

  it("el rival avanza y el lugar a confirmar no entra al repechaje", () => {
    const rows = syncAll(play(start(), "main-1-0", "p1"))
    expect(slots(get(rows, "main-2-0"))).toEqual(["p1", null])
    // Orígenes: los 3 partidos reales de 1ª ronda y la 2ª ronda de p1 (vale como bye).
    expect(repechajeSources(rows, pending)).toEqual([
      { matchId: "main-1-1", round: 1 },
      { matchId: "main-1-2", round: 1 },
      { matchId: "main-1-3", round: 1 },
      { matchId: "main-2-0", round: 2 },
    ])
    expect(rows.filter((m) => m.bracket === "repechaje").flatMap(slots)).not.toContain("p8")
  })

  it("el rival se trata como si hubiera tenido bye: si pierde su partido siguiente entra al repechaje", () => {
    let rows = syncAll(play(start(), "main-1-0", "p1"))
    for (const [id, winner] of [["main-1-1", "p4"], ["main-1-2", "p3"], ["main-1-3", "p2"]] as const) {
      rows = syncAll(play(rows, id, winner))
    }
    // Falta jugar el primer partido real de p1: el repechaje sigue abierto.
    expect(repechajeLines(rows, pending)[3]).toEqual({ kind: "pending" })
    rows = syncAll(play(rows, "main-2-0", "p4"))
    expect(repechajeLines(rows, pending)[3]).toEqual({ kind: "filled", id: "p1" })
    const inRepechaje = rows.filter((m) => m.bracket === "repechaje" && m.round === 1).flatMap(slots).filter(Boolean)
    expect(inRepechaje.sort()).toEqual(["p1", "p5", "p6", "p7"])
    expect(desiredRepechajeLineCount(rows, pending)).toBe(4)
  })

  it("si el rival gana su partido siguiente, el que pierde ahí ya había jugado: no entra", () => {
    let rows = syncAll(play(start(), "main-1-0", "p1"))
    for (const [id, winner] of [["main-1-1", "p4"], ["main-1-2", "p3"], ["main-1-3", "p2"]] as const) {
      rows = syncAll(play(rows, id, winner))
    }
    rows = syncAll(play(rows, "main-2-0", "p1"))
    expect(repechajeLines(rows, pending)[3]).toEqual({ kind: "empty" })
    const inRepechaje = rows.filter((m) => m.bracket === "repechaje" && m.round === 1).flatMap(slots).filter(Boolean)
    expect(inRepechaje.sort()).toEqual(["p5", "p6", "p7"])
  })

  it("sin la exclusión entraría al repechaje como cualquier perdedor de 1ª ronda", () => {
    const rows = sync("single_elimination", ps, play(start(), "main-1-0", "p1"))
    expect(slots(get(rows, "repechaje-1-0"))).toEqual(["p8", null])
  })

  it("no suma puntos de ranking: el lugar no tiene jugador", () => {
    const rows = play(start(), "main-1-0", "p1")
    const points = calculateRankingPoints({
      format: "single_elimination",
      participants: ps,
      matches: rows.map((m) => ({ ...m })),
      isGrandSlam: false,
    })
    // Por instancia le tocarían los puntos de cuartos, pero no hay a quién acreditárselos.
    expect(points.get("p8")).toBe(200)
    const rowsDb = ps.map((p) => ({
      id: p.id,
      player_id: p.id === "p8" ? null : `player-${p.id}`,
      player_2_id: null,
      display_name: p.id === "p8" ? TO_CONFIRM_NAME : p.id,
    }))
    expect(toConfirmIds(rowsDb)).toEqual(pending)
    expect(pointsByPlayer(rowsDb, points).size).toBe(0)
  })
})
