/**
 * Índice al que tiene que ir el foco con Tab dentro de un panel modal, o null
 * si el navegador ya lo mueve bien solo. Da la vuelta en los extremos para que
 * no salga a la barra del navegador. `current` es -1 si el foco está en el
 * panel mismo y no en uno de sus controles.
 */
export function wrapFocusIndex(current: number, count: number, backwards: boolean): number | null {
  if (count === 0) return null
  if (backwards) return current <= 0 ? count - 1 : null
  return current === count - 1 ? 0 : null
}
