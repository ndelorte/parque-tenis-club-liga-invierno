// COR-01 / COR-17: validación en el servidor de los equipos de una serie de
// playoffs (upsertPlayoffSeries y createQuarterFinalSeries). Antes el panel
// dejaba crear una final con cualquier equipo de la categoría, o con el mismo
// equipo de los dos lados, o con ids que se interpolan en un filtro `.or(...)`.
//
// Reglas: dos ids uuid distintos; la final la juegan los ganadores de las dos
// semifinales y el 3.er puesto los perdedores (ambas ya cargadas). Quién cruza
// en las semifinales (COR-02) es otra decisión y no se valida acá.

import { z } from "zod"

const uuid = z.string().uuid()

export type SemifinalResultRow = {
  home_team_id: string
  away_team_id: string
  winner_team_id: string | null
  status: string
}

// null si está bien; si no, el mensaje para el admin.
export function validatePlayoffTeamIds(homeTeamId: string, awayTeamId: string): string | null {
  if (!uuid.safeParse(homeTeamId).success || !uuid.safeParse(awayTeamId).success) {
    return "Elegí dos equipos de la lista."
  }
  if (homeTeamId === awayTeamId) return "Elegí dos equipos distintos."
  return null
}

export function validateFinalists(
  phase: "final" | "third_place",
  homeTeamId: string,
  awayTeamId: string,
  semifinals: ReadonlyArray<SemifinalResultRow>,
): string | null {
  const played = semifinals.filter(
    (s) => s.winner_team_id && (s.status === "completed" || s.status === "walkover"),
  )
  if (played.length > 2) {
    return "Hay más de dos semifinales cargadas en esta categoría; revisalas antes de crear la final."
  }
  if (played.length !== 2) return "Cargá primero el resultado de las dos semifinales."

  const expected = played
    .map((s) =>
      phase === "final"
        ? (s.winner_team_id as string)
        : s.winner_team_id === s.home_team_id
          ? s.away_team_id
          : s.home_team_id,
    )
    .sort()
  const got = [homeTeamId, awayTeamId].sort()
  if (expected[0] === got[0] && expected[1] === got[1]) return null

  return phase === "final"
    ? "La final la juegan los ganadores de las semifinales."
    : "El 3.er puesto lo juegan los perdedores de las semifinales."
}

// Partidos por puesto: cada grupo (un partido, o un triangular de tres) es una
// ronda propia, con round_number = 110 + puesto de arranque.
export const PLACEMENT_ROUND_BASE = 110
export const PLACEMENT_MIN_POSITION = 3
export const PLACEMENT_MAX_POSITION = 40

export function placementRoundNumber(fromPosition: number): number {
  return PLACEMENT_ROUND_BASE + fromPosition
}

// null si está bien; si no, el mensaje para el admin.
export function validatePlacementSpec(spec: { fromPosition: unknown; size: unknown } | undefined): string | null {
  if (!spec) return "Falta indicar qué puestos se juegan."
  const { fromPosition, size } = spec
  if (
    typeof fromPosition !== "number" ||
    !Number.isInteger(fromPosition) ||
    fromPosition < PLACEMENT_MIN_POSITION ||
    fromPosition > PLACEMENT_MAX_POSITION
  ) {
    return "El puesto de arranque tiene que ser un número entero entre 3 y 40."
  }
  if (size !== 2 && size !== 3) return "Un grupo de puestos es de 2 equipos (un partido) o de 3 (triangular)."
  return null
}
