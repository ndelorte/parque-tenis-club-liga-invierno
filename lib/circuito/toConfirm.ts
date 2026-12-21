// Inscripto "A confirmar": un lugar del cuadro reservado para alguien que
// todavía no se sabe quién es (reglas-circuito-del-parque.md, "Participantes").
// No tiene jugador vinculado, así que nunca suma puntos de ranking
// (circuito_ranking_points es por player_id) ni entra al repechaje.
//
// Se reconoce por no tener jugadores y llevar exactamente este nombre: los
// participantes importados de Challonge tampoco tienen jugador vinculado, pero
// conservan el nombre real con el que se importaron.

export const TO_CONFIRM_NAME = "A confirmar"

export interface MaybeToConfirm {
  player_id: string | null
  player_2_id: string | null
  display_name: string
}

export function isToConfirmParticipant(p: MaybeToConfirm): boolean {
  return !p.player_id && !p.player_2_id && p.display_name === TO_CONFIRM_NAME
}

export function toConfirmIds<T extends MaybeToConfirm & { id: string }>(participants: readonly T[]): Set<string> {
  return new Set(participants.filter(isToConfirmParticipant).map((p) => p.id))
}

// Partido que se le puede dar por ganado al rival: están los dos lugares
// ocupados y exactamente uno es "A confirmar". Devuelve el lado que gana, o
// null si no corresponde (falta un lugar, ninguno o los dos son "A confirmar").
export function winnerSideOverToConfirm(
  match: { participantAId: string | null; participantBId: string | null },
  toConfirm: ReadonlySet<string>,
): "A" | "B" | null {
  if (!match.participantAId || !match.participantBId) return null
  const aPending = toConfirm.has(match.participantAId)
  const bPending = toConfirm.has(match.participantBId)
  if (aPending === bPending) return null
  return aPending ? "B" : "A"
}

// El score siempre se guarda "lado A – lado B": es un walkover
// (reglas-circuito-del-parque.md, "Formato de partido").
export function walkoverScoreFor(winnerSide: "A" | "B"): string {
  return winnerSide === "A" ? "6-0 6-0" : "0-6 0-6"
}
