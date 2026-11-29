// UX-06: la modalidad (Single | Dobles) de la lista de categorías vive en
// `?modo=` para sobrevivir a "atrás", a recargar y a compartir el link.
export type CategoryMode = "single" | "dobles"

// Modalidad pedida en la query (`window.location.search`), solo si existe y
// tiene categorías; null si no hay pedido válido (queda la modalidad por defecto).
export function modeFromSearch(search: string, available: { single: number; dobles: number }): CategoryMode | null {
  const requested = new URLSearchParams(search).get("modo")
  if (requested === "single" && available.single > 0) return "single"
  if (requested === "dobles" && available.dobles > 0) return "dobles"
  return null
}
