// Nombre guardado de una inscripción (copia del nombre de sus fichas): "A" en
// single, "A / B" en dobles. En los torneos importados hay parejas con una sola
// ficha: del otro solo se conoce el texto ("Rivas / Salas"), que se conserva tal
// cual en su lugar. Lo mismo con "A / A confirmar".
// null: sin ninguna ficha no hay nada que recalcular.
export function entryName(current: string, name1: string | null, name2: string | null): string | null {
  if (name1 && name2) return `${name1} / ${name2}`
  const known = name1 ?? name2
  if (!known) return null
  const slash = current.indexOf("/")
  const other = slash < 0 ? "" : (name1 ? current.slice(slash + 1) : current.slice(0, slash)).trim()
  if (!other) return known
  return name1 ? `${known} / ${other}` : `${other} / ${known}`
}
