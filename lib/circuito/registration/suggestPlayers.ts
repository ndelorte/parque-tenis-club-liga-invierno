// Fichas para sugerir al confirmar una inscripción (I5). Usa la búsqueda de nombres
// parecidos del panel; el admin elige una, busca otra o crea una nueva. Nada se
// vincula solo.

import {
  editDistance,
  findSimilarPlayers,
  nameKey,
  nameTokens,
  tokensClose,
  type NamedPlayer,
} from "@/lib/players/similarNames"

export const MAX_SUGGESTIONS = 3

/** De la más parecida a la menos. Vacío si ninguna se parece. */
export function suggestPlayers<T extends NamedPlayer>(players: T[], writtenName: string): T[] {
  const [word, ...rest] = nameTokens(writtenName)
  // Al compañero se lo suele anotar solo con el apellido. Una palabra suelta puede
  // ser de muchos: se sugiere solo si coinciden pocos.
  if (word && rest.length === 0) {
    const close =
      word.length > 1
        ? players.filter((p) => nameTokens(p.displayName).some((t) => t.length > 1 && tokensClose(word, t)))
        : []
    return close.length <= MAX_SUGGESTIONS ? close : []
  }
  const key = nameKey(writtenName)
  return findSimilarPlayers(players, writtenName)
    .map(({ player, match }) => ({ player, distance: match === "same" ? 0 : editDistance(key, nameKey(player.displayName)) }))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, MAX_SUGGESTIONS)
    .map(({ player }) => player)
}
