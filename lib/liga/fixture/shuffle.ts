// Mezcla una lista (Fisher-Yates) sin modificar la original. `random` se puede
// inyectar para testear; por defecto usa Math.random.
export function shuffle<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

// Sube (-1) o baja (+1) el elemento en `index`. Si no se puede mover, devuelve
// la misma lista.
export function moveItem<T>(items: readonly T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction
  if (index < 0 || index >= items.length || target < 0 || target >= items.length) return [...items]
  const result = [...items]
  ;[result[index], result[target]] = [result[target], result[index]]
  return result
}
