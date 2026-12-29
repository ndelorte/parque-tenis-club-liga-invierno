import { nameKey } from "../similarNames"
import { suggestPlayer, type Suggestion } from "./suggest"
import type { Calculable, InterparqueEditionRow, InterparqueMatchRow, InterparquePlayerRow, PlayerRow } from "./types"

export interface InterparquePerson {
  name: string
  editions: number[]
  suggestion: Suggestion | null
}

// Interparque tiene jugadores propios (una fila por edición) y no hay columna
// que los vincule con `players`: ningún partido es calculable hoy. `withUnique`
// estima cuántos lo serían si se aceptaran las coincidencias únicas.
export function auditInterparque(input: {
  editions: InterparqueEditionRow[]
  interparquePlayers: InterparquePlayerRow[]
  matches: InterparqueMatchRow[]
  players: PlayerRow[] | null
}) {
  const editionNumber = new Map(input.editions.map((e) => [e.id, e.number]))
  const byKey = new Map<string, { name: string; editions: Set<number>; ids: string[] }>()

  for (const row of input.interparquePlayers) {
    const name = `${row.last_name} ${row.first_name}`.trim()
    const key = nameKey(name)
    const person = byKey.get(key) ?? { name, editions: new Set<number>(), ids: [] }
    const number = editionNumber.get(row.edition_id)
    if (number !== undefined) person.editions.add(number)
    person.ids.push(row.id)
    byKey.set(key, person)
  }

  const suggestible = new Set<string>()
  const people: InterparquePerson[] = [...byKey.values()]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((person) => {
      const suggestion = input.players ? suggestPlayer(person.name, input.players) : null
      if (suggestion?.result === "unique") person.ids.forEach((id) => suggestible.add(id))
      return { name: person.name, editions: [...person.editions].sort((a, b) => a - b), suggestion }
    })

  const withWinner = input.matches.filter((m) => m.winner_player_id)
  const h2h: Calculable = { calculable: 0, total: input.matches.length }
  const withUnique = withWinner.filter((m) => suggestible.has(m.player_a_id) && suggestible.has(m.player_b_id)).length

  return { people, h2h, withUnique }
}
