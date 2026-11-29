import type { Tournament } from "@/lib/tournament/types"

// Etapas de una edición de la Liga y cuándo se ven los equipos en público.
//
// - registration: inscripción abierta → formulario, resumen del reglamento
//   y link al reglamento completo. Sin tablas ni equipos.
// - drawing: inscripción cerrada y todavía sin series (cuadros sin sortear).
//   Con el flag destildado ya se listan los equipos inscriptos.
// - playing: ya hay series cargadas → la vista activa de siempre.
// - finished: edición cerrada; se ve como siempre.
//
// Sin flag manual: todo se deduce de `registration_open` y de si hay series.
//
// La fecha de cierre (`registration_deadline`) cierra la inscripción aunque el
// flag siga tildado, pero NO publica nada: con el cierre vencido y el flag
// todavía en `true` la etapa es "drawing", haya o no series cargadas. Publicar
// el tablero y los equipos sigue requiriendo destildar `registration_open`,
// así un fixture cargado antes del sorteo no sale solo a la medianoche.

export type EditionStage = "registration" | "drawing" | "playing" | "finished"

type StageTournament = Pick<Tournament, "status" | "registration_open">

// `registrationOpenNow`: la inscripción efectiva (flag y fecha de cierre), de
// `getRegistrationAvailability(...).open`. Si no se pasa, vale el flag.
export function getEditionStage(
  tournament: StageTournament,
  hasSeries: boolean,
  registrationOpenNow: boolean = tournament.registration_open ?? false,
): EditionStage {
  if (tournament.status === "finished") return "finished"
  if (registrationOpenNow) return "registration"
  // Cerrada por fecha con el flag todavía tildado: sin publicar.
  if (tournament.registration_open) return "drawing"
  return hasSeries ? "playing" : "drawing"
}

// Los equipos de una edición en curso (lista de inscriptos y página de cada
// equipo) se ven desde que el organizador cierra la inscripción, aunque todavía
// no haya series. Las ediciones finalizadas, siempre.
// Decisión del 29/11/2026; antes hacían falta además series cargadas.
export function areTeamsPublic(tournament: StageTournament): boolean {
  if (tournament.status === "finished") return true
  // Una edición todavía no activa ("Próximamente") no muestra equipos.
  if (tournament.status !== "active") return false
  return !tournament.registration_open
}

// La tabla, el fixture y la página de una categoría de una edición en curso se
// ven solo con la inscripción cerrada y series cargadas en esa categoría.
export function isCategoryPublic(tournament: StageTournament, categoryHasSeries: boolean): boolean {
  if (tournament.status === "finished") return true
  return !tournament.registration_open && categoryHasSeries
}

// "Series cargadas": alguna ronda con al menos una serie.
export function roundsHaveSeries(rounds: Array<{ series: unknown[] }>): boolean {
  return rounds.some((r) => r.series.length > 0)
}
