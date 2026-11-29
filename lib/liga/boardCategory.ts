// Categoría activa del tablero de la edición. La pedida (la que eligió el
// usuario o la del link compartido ?categoria=) solo vale si existe en la
// edición; si no, queda la primera. Sin categorías: "".
export function pickBoardCategory(wanted: string | null | undefined, slugs: readonly string[]): string {
  if (wanted && slugs.includes(wanted)) return wanted
  return slugs[0] ?? ""
}
