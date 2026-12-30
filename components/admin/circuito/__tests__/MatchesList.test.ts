import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"
import { get, participants, play, slots, sync, toRows } from "@/lib/circuito/__tests__/bracketTestUtils"
import { CIRCUITO_FORMAT_SPEC } from "@/lib/circuito/formatSpec"
import { generateBracket } from "@/lib/circuito/generateBracket"
import type { BracketSlotMatch } from "@/lib/circuito/syncBracketSlots"
import type { DrawFormatKind } from "@/lib/circuito/types"
import { MatchesList } from "../MatchesList"

vi.mock("@/app/actions/circuito", () => ({}))

const num = (id: string | null) => Number(id!.slice(1))
const rules = { year: 2027, tieChoices: [] }

/** Zonas jugadas por orden de nivel, salvo los tres de `tied`, que se ganan en ronda. */
function played(n: number, format: DrawFormatKind, tiedOf: (zone: string[]) => string[]) {
  const ps = participants(n)
  let rows = toRows(generateBracket(ps, CIRCUITO_FORMAT_SPEC), "main")
  const inTiedZone = rows.filter((m) => m.round === 1 && m.zone !== "B").flatMap((m) => [m.participantAId!, m.participantBId!])
  const tied = tiedOf([...new Set(inTiedZone)].sort((a, b) => num(a) - num(b)))
  for (const m of rows.filter((x) => x.round === 1)) {
    const [low, high] = [m.participantAId!, m.participantBId!].sort((a, b) => num(a) - num(b))
    rows = play(rows, m.id, low === tied[0] && high === tied[2] ? high : low)
  }
  return sync(format, ps, rows, rules)
}

function render(n: number, format: DrawFormatKind, rows: BracketSlotMatch[]): string {
  const html = renderToStaticMarkup(
    createElement(MatchesList, {
      categoryId: "c",
      part: "main",
      matches: rows.map((m) => ({
        id: m.id,
        bracket: m.bracket,
        round_number: m.round,
        position: m.position,
        zone: m.zone,
        participant_a_id: m.participantAId,
        participant_b_id: m.participantBId,
        score: m.score,
        status: m.winnerId ? "played" : "scheduled",
        winner_id: m.winnerId,
        is_walkover: false,
      })),
      participantNames: Object.fromEntries(participants(n).map((p) => [p.id, `Jugador${num(p.id)}`])),
      participantSeeds: {},
      editionSlug: "e",
      categorySlug: "s",
      format,
      zoneRules: rules,
    }),
  )
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ")
}

describe("un lugar que espera el desempate no es un pase libre", () => {
  it("4 inscriptos, empate de tres en el segundo: la final", () => {
    const rows = played(4, "round_robin_with_final", (zone) => zone.slice(1))
    expect(slots(get(rows, "main-2-0"))).toEqual(["p1", null])
    const text = render(4, "round_robin_with_final", rows)
    expect(text).toContain("Jugador1 vs Empate, a definir")
    expect(text).not.toMatch(/bye|Pase libre/)
  })

  it("6 inscriptos, empate en la Zona A y la Zona B terminada: la semifinal 2", () => {
    const rows = played(6, "groups_then_knockout", (zone) => zone)
    const [firstB, waiting] = slots(get(rows, "main-2-1"))
    expect([firstB, waiting]).toEqual([expect.any(String), null])
    const text = render(6, "groups_then_knockout", rows)
    expect(text).toContain(`Jugador${num(firstB)} Empate, a definir`)
    expect(text).not.toMatch(/bye|Pase libre/)
  })

  it("con una zona sin terminar, el lugar dice «Por definir»", () => {
    const rows = played(6, "groups_then_knockout", (zone) => zone).map((m) =>
      m.round === 1 && m.zone === "A" ? { ...m, winnerId: null, score: null } : m,
    )
    const text = render(6, "groups_then_knockout", rows)
    expect(text).toContain(`Jugador${num(slots(get(rows, "main-2-1"))[0])} Por definir`)
    expect(text).not.toMatch(/bye|Pase libre|Empate/)
  })

  it("en eliminación directa el pase libre de la primera ronda sigue igual", () => {
    const rows = toRows(generateBracket(participants(9), CIRCUITO_FORMAT_SPEC), "main")
    expect(render(9, "single_elimination", rows)).toContain("Pase libre")
  })
})
