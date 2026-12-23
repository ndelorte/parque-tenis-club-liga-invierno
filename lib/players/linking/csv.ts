// Lectura de los CSV que revisa el dueño: decisiones de vínculo y lista de WO.
// Un encabezado incorrecto corta la corrida; una fila inválida se informa y se saltea.

import { parseCSV } from "../../../scripts/lib/csv"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export interface CsvResult<T> {
  rows: T[]
  errors: string[]
}

// Sin BOM (Excel) y con los encabezados en minúscula.
function readRows(content: string, required: readonly string[]): Record<string, string>[] {
  const lines = content.replace(/^\uFEFF/, "").split(/\r?\n/)
  const index = lines.findIndex((l) => l.trim() && !l.trim().startsWith("#"))
  const headers = index === -1 ? [] : lines[index].split(",").map((h) => h.trim().replace(/^"|"$/g, "").toLowerCase())
  const missing = required.filter((h) => !headers.includes(h))
  if (missing.length > 0) {
    throw new Error(`El CSV no tiene las columnas esperadas (${required.join(",")}); faltan: ${missing.join(", ")}`)
  }
  return parseCSV([headers.join(","), ...lines.slice(index + 1)].join("\n"))
}

// Cada id puede aparecer una sola vez; repetido con datos distintos, se descartan todas sus filas.
function uniqueById<T>(rows: T[], idOf: (row: T) => string, errors: string[]): T[] {
  const byId = new Map<string, T[]>()
  for (const row of rows) byId.set(idOf(row), [...(byId.get(idOf(row)) ?? []), row])
  const out: T[] = []
  for (const [id, group] of byId) {
    if (new Set(group.map((r) => JSON.stringify(r))).size === 1) out.push(group[0])
    else errors.push(`${id}: aparece en ${group.length} filas que se contradicen; no se usa ninguna`)
  }
  return out
}

export interface LinkDecision {
  targetId: string
  playerId: string | null
  player2Id: string | null
}

function parseDecisions(content: string, idColumn: string, withPartner: boolean): CsvResult<LinkDecision> {
  const columns = withPartner ? [idColumn, "player_id", "player_2_id"] : [idColumn, "player_id"]
  const errors: string[] = []
  const rows: LinkDecision[] = []
  readRows(content, columns).forEach((raw, i) => {
    const values = columns.map((c) => (raw[c] ?? "").toLowerCase())
    const [targetId, playerId, player2Id = ""] = values
    const invalid = values.filter((v) => v !== "" && !UUID.test(v))
    if (!targetId || invalid.length > 0) {
      errors.push(`Fila de datos ${i + 1}: id vacío o mal formado (${values.join(",")})`)
    } else if (playerId || player2Id) {
      // Sin ningún jugador es un caso todavía sin decidir: no es un error.
      rows.push({ targetId, playerId: playerId || null, player2Id: player2Id || null })
    }
  })
  return { rows: uniqueById(rows, (r) => r.targetId, errors), errors }
}

export const parseMidMasterDecisions = (content: string) => parseDecisions(content, "participant_id", true)
export const parseInterparqueDecisions = (content: string) => parseDecisions(content, "interparque_player_id", false)

export interface WalkoverRow {
  matchId: string
  isWalkover: boolean
}

export function parseWalkoverList(content: string): CsvResult<WalkoverRow> {
  const errors: string[] = []
  const rows: WalkoverRow[] = []
  readRows(content, ["match_id", "es_wo"]).forEach((raw, i) => {
    const matchId = (raw.match_id ?? "").toLowerCase()
    const answer = (raw.es_wo ?? "").toUpperCase()
    if (!UUID.test(matchId)) errors.push(`Fila de datos ${i + 1}: match_id vacío o mal formado ("${matchId}")`)
    else if (answer !== "S" && answer !== "N") errors.push(`Fila de datos ${i + 1}: es_wo tiene que ser S o N ("${raw.es_wo ?? ""}")`)
    else rows.push({ matchId, isWalkover: answer === "S" })
  })
  return { rows: uniqueById(rows, (r) => r.matchId, errors), errors }
}
