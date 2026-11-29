import { searchPlayers } from "@/lib/players/searchPlayers"
import { nameKey } from "@/lib/players/similarNames"
import { isValidDni, normalizeDni } from "./normalizeDni"

// Autocompletado de jugadores existentes en la carga manual del panel.
// Lógica pura (sin base de datos ni React). Los datos privados (DNI, fecha de
// nacimiento) solo los arma la server action con guardia admin; este archivo
// no los lee de ningún lado ni los puede mostrar en una página pública.

export const LOOKUP_MIN_CHARS = 2
export const LOOKUP_MAX_CHARS = 60
export const LOOKUP_LIMIT = 8

// Un jugador de la base, listo para completar el formulario.
export interface LookupPlayer {
  id: string
  firstName: string
  lastName: string
  // "Apellido Nombre", el formato del sitio.
  displayName: string
  // DNI normalizado (solo dígitos) o null si todavía no se cargó.
  dni: string | null
  // "YYYY-MM-DD" o null.
  birthDate: string | null
}

// Fila de `players` (sin datos privados).
export interface LookupPlayerRow {
  id: string
  first_name: string | null
  last_name: string | null
  display_name: string
}

export interface LookupPrivateRow {
  player_id: string
  dni: string
  birth_date: string | null
}

export type LookupQuery = { kind: "dni"; dni: string } | { kind: "text"; text: string }

// Qué se está buscando: un DNI completo (7 u 8 dígitos, con o sin puntos),
// un texto de al menos 2 caracteres, o nada que valga la pena consultar.
export function classifyLookupQuery(raw: string): LookupQuery | null {
  const text = raw.replace(/\s+/g, " ").trim()
  if (/^[\d.\s-]+$/.test(text) && isValidDni(text)) return { kind: "dni", dni: normalizeDni(text) }
  if (text.length < LOOKUP_MIN_CHARS) return null
  return { kind: "text", text }
}

// "12345678" -> "12.345.678"
export function formatDni(dni: string): string {
  const digits = normalizeDni(dni)
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".")
}

// Los jugadores cargados desde el panel a veces no tienen apellido separado
// (todo el nombre quedó en first_name/display_name): ahí se deja el nombre
// completo en "Nombre" y el apellido vacío para que el organizador lo corrija
// (mismo criterio que correctTeamPlayer).
export function toLookupPlayer(row: LookupPlayerRow, priv: Pick<LookupPrivateRow, "dni" | "birth_date"> | null): LookupPlayer {
  const hasSplit = Boolean(row.last_name && row.last_name.trim())
  return {
    id: row.id,
    firstName: hasSplit ? (row.first_name ?? "").trim() : row.display_name.trim(),
    lastName: hasSplit ? (row.last_name ?? "").trim() : "",
    displayName: row.display_name,
    dni: priv?.dni ? normalizeDni(priv.dni) : null,
    birthDate: priv?.birth_date ? priv.birth_date : null,
  }
}

// Coincidencias por nombre: sin mayúsculas ni tildes, palabras en cualquier
// orden (lib/players/searchPlayers.ts). Primero los que empiezan con lo
// escrito. Como mucho `limit`.
export function matchPlayersByText(rows: LookupPlayerRow[], text: string, limit: number = LOOKUP_LIMIT): LookupPlayerRow[] {
  const searchable = rows.map((row) => ({
    row,
    // El nombre a mostrar manda en el orden; nombre y apellido sueltos
    // suman por si display_name quedó escrito distinto.
    displayName: `${row.display_name} ${row.first_name ?? ""} ${row.last_name ?? ""}`,
  }))
  return searchPlayers(searchable, text, limit).map((s) => s.row)
}

// ——— Completar el formulario ———

export interface PlayerFormRow {
  firstName: string
  lastName: string
  dni: string
  birthDate: string
}

export type PlayerFill = PlayerFormRow
export type FillSource = "name" | "dni"

// Qué valores quedan en la fila al elegir un jugador.
// - Elegido por nombre: se completa todo con lo que hay en la base; lo que la
//   base no tiene queda vacío para tipear (nunca se mezcla con otra persona).
// - Elegido por el DNI ya escrito: el DNI se conserva, se completan nombre y
//   apellido, y la fecha escrita se mantiene si la base no tiene una.
export function buildFillPatch(player: LookupPlayer, current: PlayerFormRow, source: FillSource): PlayerFill {
  if (source === "name") {
    return {
      firstName: player.firstName,
      lastName: player.lastName,
      dni: player.dni ?? "",
      birthDate: player.birthDate ?? "",
    }
  }
  return {
    firstName: player.firstName || current.firstName,
    lastName: player.lastName || current.lastName,
    dni: current.dni,
    birthDate: player.birthDate ?? current.birthDate,
  }
}

// Al ofrecer completar por DNI: ¿pisaría un nombre que ya se tipeó y es de
// otra persona? Si el nombre escrito es el mismo (otro orden, sin tildes) o
// no hay nada escrito, no pisa nada.
export function dniFillReplacesTypedName(player: LookupPlayer, current: PlayerFormRow): boolean {
  const typed = `${current.firstName} ${current.lastName}`.trim()
  if (!typed) return false
  return nameKey(typed) !== nameKey(`${player.firstName} ${player.lastName}`)
}

// ——— Repetidos dentro del formulario ———

export interface RepeatCheckRow {
  dni: string
  // id del jugador de la base elegido en esta fila (null si se tipeó a mano).
  playerId: string | null
}

// Para cada fila, el índice de una fila ANTERIOR que parece ser el mismo
// jugador (mismo DNI válido o mismo jugador de la base), o null. Es un aviso
// temprano: el esquema (schema.ts) y el servidor siguen rechazando los DNI
// repetidos al enviar.
export function findRepeatedPlayers(rows: RepeatCheckRow[]): Array<number | null> {
  return rows.map((row, i) => {
    const dni = isValidDni(row.dni) ? normalizeDni(row.dni) : null
    for (let j = 0; j < i; j++) {
      const other = rows[j]
      if (row.playerId && row.playerId === other.playerId) return j
      if (dni && isValidDni(other.dni) && normalizeDni(other.dni) === dni) return j
    }
    return null
  })
}
