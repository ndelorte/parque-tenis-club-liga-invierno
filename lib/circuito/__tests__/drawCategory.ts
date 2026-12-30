import type { CircuitoMatchRow, CircuitoParticipantRow } from "@/lib/data/circuito/types"
import { buildDraw, type Draw, type DrawInput } from "@/lib/fixtures/circuitoDraw"
import { seededRandom } from "@/lib/fixtures/random"

// Cuadro de `size` inscriptos (p1 es el preclasificado 1) armado y avanzado con
// el motor del panel: jugadas todas las rondas anteriores a `round` y `played`
// partidos de esa ronda.
export function drawCategory(
  size: number,
  round: number,
  played: number,
  options: { year?: number; zoneTie?: DrawInput["zoneTie"]; key?: string } = {},
): { participants: CircuitoParticipantRow[]; matches: CircuitoMatchRow[]; tieChoices: Draw["tieChoices"] } {
  const key = options.key ?? "c"
  const createdAt = "2027-06-01T12:00:00.000Z"
  const participants = Array.from({ length: size }, (_, i): CircuitoParticipantRow => ({
    id: `${key}-p${i + 1}`,
    category_id: key,
    player_id: `${key}-jugador-${i + 1}`,
    player_2_id: null,
    display_name: `Jugador ${i + 1}`,
    seed: i < 8 ? i + 1 : null,
    created_at: createdAt,
    updated_at: createdAt,
  }))
  let next = 0
  const { matches, tieChoices } = buildDraw({
    year: options.year ?? 2027,
    categoryId: key,
    participants,
    progress: { round, played },
    createdAt,
    random: seededRandom(`${key}:${size}`),
    nextId: () => `${key}-m${++next}`,
    zoneTie: options.zoneTie,
  })
  return { participants, matches, tieChoices }
}
