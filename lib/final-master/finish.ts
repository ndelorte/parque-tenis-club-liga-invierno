// Finalizar el Final Master (lógica pura, sin Supabase).
//
// Estados de la edición: upcoming (borrador, invisible) → active (publicado,
// "en juego") → finished (finalizado: sigue visible con sus resultados, pero
// deja de figurar como en juego en la home y en el Circuito).
//
// Decisión del dueño: finalizar con categorías sin la final jugada se advierte
// pero se permite.

export type FinalMasterStatus = "upcoming" | "active" | "finished"

export const FINAL_MASTER_STATUS_LABEL: Record<FinalMasterStatus, string> = {
  upcoming: "Borrador",
  active: "Publicado",
  finished: "Finalizado",
}

export const FINAL_MASTER_STATUS_HINT: Record<FinalMasterStatus, string> = {
  upcoming: "No se ve en la web pública.",
  active: "Se ve en la web pública y figura como en juego.",
  finished: "Se ve en la web pública con sus resultados, pero ya no figura como en juego.",
}

export function finalMasterStatusLabel(status: string): string {
  return FINAL_MASTER_STATUS_LABEL[status as FinalMasterStatus] ?? status
}

// Mensaje de las acciones que cambian inscriptos o cuadros cuando el torneo
// está finalizado (corregir un resultado o una fecha sigue permitido).
export const FINAL_MASTER_FINISHED_LOCK_MESSAGE =
  "El torneo está finalizado: no se pueden cambiar inscriptos ni cuadros. Reabrilo desde la página del Final Master si hace falta."

// La final cuenta como jugada solo si tiene ganador o estado jugado/W.O.: un
// score parcial sin ganador (partido a medias) no alcanza.
export function isFinalPlayed(match: { status?: string | null; winner_participant_id?: string | null }): boolean {
  return !!match.winner_participant_id || match.status === "played" || match.status === "walkover"
}

export interface FinishCheckCategory {
  category: { name: string }
  entriesCount: number
  // Hay una final jugada (ver isFinalPlayed).
  finalPlayed: boolean
}

// Categorías que participan del torneo (tienen inscriptos) y todavía no tienen
// la final jugada. Las categorías sin inscriptos no se juegan: no cuentan.
export function categoriesWithoutPlayedFinal(summaries: FinishCheckCategory[]): string[] {
  return summaries.filter((s) => s.entriesCount > 0 && !s.finalPlayed).map((s) => s.category.name)
}
