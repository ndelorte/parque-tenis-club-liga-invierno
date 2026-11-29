// COR-03: el ganador de cada cancha tiene que coincidir con el score cargado.
// La tabla de posiciones se calcula desde el score (aggregateSeriesMatches), no
// desde el ganador que elige el admin: si se contradicen, el resultado público
// de la serie y la tabla dejan de coincidir.
//
// Se corre en el servidor, después de validateSeriesResultTeams (los equipos
// local/visitante ya coinciden con la base). El score se escribe desde el lado
// del local: "6-3 4-6 7-6" = el local ganó 2 sets a 1.
//
// - W.O. general: las canchas no se usan; se devuelven como llegaron.
// - Cancha con W.O. (marcada) o sin score: se deja como viene (el W.O. se
//   normaliza al guardar; sin score el admin sigue pudiendo elegir ganador,
//   comportamiento previo que se mantiene hasta que el dueño decida otra cosa).
// - Score interpretable (lo lee parseScore): el ganador es el que dice el score.
//   Si había otro elegido se rechaza; si no había ninguno, se completa.
//   Sets raros pero interpretables (por ejemplo 7-4) se aceptan: decisión del
//   dueño, "advertir pero permitir".
// - Antes de interpretar se normaliza el score (normalizeScore: guion largo o
//   raya a "-", coma o punto y coma entre sets a espacio) y se devuelve así.
// - Score no interpretable (formato, tercer set que no es 7-6/6-7, 1 set a 1 sin
//   tercero): se rechaza. Solo se acepta como W.O.

import { normalizeScore, parseScore } from "./parseScore"

export interface CourtScoreInput {
  courtNumber: number
  score: string | null | undefined
  winnerTeamId: string | null
  isWalkover: boolean
}

export type ResolveCourtWinnersResult<C extends CourtScoreInput> =
  | { ok: true; courts: C[] }
  | { ok: false; error: string }

const SCORE_HELP = "Escribilo desde el lado del equipo local, por ejemplo 6-4 3-6 7-6. Si fue W.O., marcalo como W.O."

export function resolveCourtWinnersFromScores<C extends CourtScoreInput>(
  courts: ReadonlyArray<C>,
  teams: { homeTeamId: string; awayTeamId: string },
  options: { isGeneralWalkover?: boolean } = {},
): ResolveCourtWinnersResult<C> {
  if (options.isGeneralWalkover) return { ok: true, courts: [...courts] }

  const resolved: C[] = []
  for (const court of courts) {
    const score = court.score ? normalizeScore(court.score) : ""
    if (court.isWalkover || !score) {
      resolved.push(court)
      continue
    }

    let homeSets: number
    let awaySets: number
    try {
      const parsed = parseScore(score)
      homeSets = parsed.home_sets_won
      awaySets = parsed.away_sets_won
    } catch (e) {
      const reason = e instanceof Error ? e.message : "no se puede leer"
      return {
        ok: false,
        error: `Cancha ${court.courtNumber}: el resultado "${score}" no se puede leer (${reason}). ${SCORE_HELP}`,
      }
    }
    if (homeSets === awaySets) {
      return {
        ok: false,
        error: `Cancha ${court.courtNumber}: el resultado "${score}" no define un ganador (falta el tercer set). ${SCORE_HELP}`,
      }
    }

    const homeWins = homeSets > awaySets
    const expected = homeWins ? teams.homeTeamId : teams.awayTeamId
    if (court.winnerTeamId && court.winnerTeamId !== expected) {
      return {
        ok: false,
        error: `Cancha ${court.courtNumber}: el resultado "${score}" lo gana el equipo ${homeWins ? "local" : "visitante"}, pero elegiste al ${homeWins ? "visitante" : "local"}. Corregí el resultado o el ganador (el resultado se escribe desde el lado del local).`,
      }
    }
    // Se guarda el score ya normalizado, que es el que lee la tabla.
    resolved.push({ ...court, score, winnerTeamId: expected })
  }
  return { ok: true, courts: resolved }
}
