// Construcción de URLs de Liga Invierno/Verano con scope de temporada
// (Sprint L2; ruta base renombrada de /liga-invierno a /ligas-invierno-verano
// para reflejar que cubre ambas ligas).

export const LIGAS_BASE = "/ligas-invierno-verano";

export function seasonHref(seasonSlug: string): string {
  return `${LIGAS_BASE}/${seasonSlug}`;
}

// Ancla del tablero de la edición (LigaBoard), para volver sin pasar por el hero.
export const BOARD_ANCHOR = "tablero";

// Vista de una categoría en una edición en juego: es el tablero de la edición
// con la categoría elegida (?categoria=). Es la única vista del torneo; la
// página /categorias/[slug] redirige acá.
export function boardCategoryHref(seasonSlug: string, categorySlug: string): string {
  return `${LIGAS_BASE}/${seasonSlug}?categoria=${encodeURIComponent(categorySlug)}#${BOARD_ANCHOR}`;
}

// Página propia de la categoría. Solo para ediciones finalizadas (tabla final
// y cuadro): en una edición en juego redirige al tablero (boardCategoryHref).
export function categoryHref(seasonSlug: string, categorySlug: string): string {
  return `${LIGAS_BASE}/${seasonSlug}/categorias/${categorySlug}`;
}

export function teamHref(seasonSlug: string, categorySlug: string, teamSlug: string): string {
  return `${LIGAS_BASE}/${seasonSlug}/equipos/${categorySlug}/${teamSlug}`;
}
