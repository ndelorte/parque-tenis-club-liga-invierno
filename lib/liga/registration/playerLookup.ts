import { searchPlayers } from "@/lib/players/searchPlayers"
import { nameKey, nameTokens } from "@/lib/players/similarNames"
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

// Qué valores quedan en la fila al elegir un jugador. Un dato que la base no
// tiene nunca borra lo que el organizador ya escribió.
// - Elegido por nombre: nombre y apellido salen de la base; DNI y fecha salen de
//   la base si los tiene (pisan lo escrito, y la opción lo avisa si es un DNI
//   distinto) y si no, se conserva lo escrito.
// - Elegido por el DNI ya escrito: el DNI se conserva y se completan nombre y
//   apellido.
export function buildFillPatch(player: LookupPlayer, current: PlayerFormRow, source: FillSource): PlayerFill {
  const baseFirstName = player.lastName ? player.firstName : firstNameWithoutTypedSurname(player.firstName, current)
  return {
    firstName: baseFirstName || current.firstName,
    lastName: player.lastName || current.lastName,
    dni: source === "name" ? (player.dni ?? current.dni) : current.dni,
    birthDate: player.birthDate ?? current.birthDate,
  }
}

// Una ficha sin apellido separado trae el nombre completo en `firstName`
// ("Lopez Ana"). Si el organizador ya escribió un apellido que es parte de ese
// nombre ("Lopez"), se le sacan esas palabras para no dejar "Lopez Ana" en
// Nombre y "Lopez" en Apellido. Si el apellido escrito no está completo en el
// nombre, o no quedaría nada, se deja el nombre como está.
function firstNameWithoutTypedSurname(fullName: string, current: PlayerFormRow): string {
  const typed = nameTokens(current.lastName)
  if (typed.length === 0) return fullName
  const words = fullName.trim().split(/\s+/)
  const normalized = words.map((w) => nameTokens(w).join(""))
  if (!typed.every((t) => normalized.includes(t))) return fullName
  const rest = words.filter((_, i) => !typed.includes(normalized[i]))
  return rest.length > 0 ? rest.join(" ") : fullName
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

// Al elegir un jugador: ¿pisaría una fecha de nacimiento ya escrita (válida)
// con otra distinta de la base?
export function fillReplacesTypedBirthDate(player: LookupPlayer, current: PlayerFormRow): boolean {
  if (!player.birthDate || !ISO_DATE.test(player.birthDate) || !ISO_DATE.test(current.birthDate)) return false
  return player.birthDate !== current.birthDate
}

// Al elegir por nombre: ¿pisaría un DNI ya escrito (válido) que es distinto
// del que tiene la base?
export function nameFillReplacesTypedDni(player: LookupPlayer, current: PlayerFormRow): boolean {
  if (!player.dni || !isValidDni(player.dni) || !isValidDni(current.dni)) return false
  return normalizeDni(player.dni) !== normalizeDni(current.dni)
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

// ——— Homónimos ———

// Opciones que se verían idénticas (mismo nombre y sin DNI) llevan un número
// de ficha para distinguirlas ("ficha 1 de 2"), según el orden de la lista.
// Con DNI cargado ya se distinguen solas. Sin consultas extra: usa solo lo que
// ya viene en la lista.
export function homonymHints(players: LookupPlayer[]): Array<string | null> {
  const key = (p: LookupPlayer) => nameKey(p.displayName)
  const groups = new Map<string, number[]>()
  players.forEach((p, i) => {
    if (p.dni) return
    const k = key(p)
    groups.set(k, [...(groups.get(k) ?? []), i])
  })
  const hints: Array<string | null> = players.map(() => null)
  for (const idxs of groups.values()) {
    if (idxs.length < 2) continue
    idxs.forEach((playerIndex, n) => {
      hints[playerIndex] = `ficha ${n + 1} de ${idxs.length}`
    })
  }
  return hints
}
