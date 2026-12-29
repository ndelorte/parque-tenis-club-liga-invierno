import { describe, expect, it } from "vitest"
import { parseInterparqueDecisions, parseMidMasterDecisions, parseWalkoverList } from "../csv"

const A = "11111111-1111-1111-1111-111111111111"
const B = "22222222-2222-2222-2222-222222222222"

describe("parseWalkoverList", () => {
  it("acepta BOM, CRLF, encabezado en mayúsculas y s/n", () => {
    const result = parseWalkoverList(`\uFEFFMATCH_ID,Es_WO\r\n${A},s\r\n${B},N\r\n`)
    expect(result).toEqual({ rows: [{ matchId: A, isWalkover: true }, { matchId: B, isWalkover: false }], errors: [] })
  })
  it("informa filas inválidas y contradictorias", () => {
    const result = parseWalkoverList(`match_id,es_wo\nabc,S\n${B},quizás\n${A},S\n${A},N`)
    expect(result.rows).toEqual([])
    expect(result.errors).toHaveLength(3)
  })
  it("rechaza un encabezado incorrecto", () => {
    expect(() => parseWalkoverList(`id,wo\n${A},S`)).toThrow(/match_id/)
    expect(() => parseWalkoverList("")).toThrow(/columnas/)
  })
})

describe("decisiones", () => {
  it("lee las columnas y saltea las filas sin decidir", () => {
    const result = parseMidMasterDecisions(`\uFEFFparticipant_id,player_id,player_2_id\n${A},${B},\n${B},,`)
    expect(result).toEqual({ rows: [{ targetId: A, playerId: B, player2Id: null }], errors: [] })
  })
  it("informa ids mal formados y exige encabezados", () => {
    expect(parseInterparqueDecisions(`interparque_player_id,player_id\n${A},juan`).errors).toHaveLength(1)
    expect(() => parseMidMasterDecisions(`participant_id,player_id\n${A},${B}`)).toThrow(/player_2_id/)
  })
})
