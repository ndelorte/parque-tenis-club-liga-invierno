// Decisión del club (2026-12-03): en las vistas públicas, el cuadro de la fase
// final no muestra nombres de equipos mientras la fase regular no terminó;
// hasta entonces se ve solo la posición ("4.º vs 5.º"), aunque el cruce ya
// tenga una serie cargada (hotfix 2026-12-03: las series de playoff creadas
// antes de terminar la fase regular dejaban ver los equipos). Lógica pura: la
// consumen bracketView.ts y los componentes públicos (no el panel admin).

type RoundLike = { phase: string; series: ReadonlyArray<{ status: string }> }

// Una serie cancelada cuenta como terminada (decisión del club, 2026-12-03,
// OQ-V3-03): no bloquea la confirmación de equipos. Mismo criterio que
// lib/home/enJuego.ts.
const FINISHED_STATUSES = ["completed", "walkover", "cancelled"]

// Fase regular completa: hay series regulares y todas están terminadas
// (completed, walkover o cancelled). Sin series, o con una pendiente,
// reprogramada o en juego, no está completa.
export function isRegularPhaseComplete(rounds: ReadonlyArray<RoundLike>): boolean {
  const regularSeries = rounds.filter((r) => r.phase === "regular").flatMap((r) => r.series)
  return regularSeries.length > 0 && regularSeries.every((s) => FINISHED_STATUSES.includes(s.status))
}

// Un lugar del cuadro muestra el nombre del equipo solo si la fase regular está
// completa. Que el cruce ya tenga una serie cargada no alcanza: `hasSeries` se
// conserva en la firma para no tocar a los llamadores.
export function showTeamNames(regularPhaseComplete: boolean, hasSeries: boolean): boolean {
  void hasSeries
  return regularPhaseComplete
}

// Texto del subtítulo de "Fase Final" en las vistas públicas.
export function bracketSubtitle(provisional: boolean, regularPhaseComplete: boolean): string {
  if (!provisional) return "Cuadro final"
  return regularPhaseComplete ? "Con las posiciones actuales provisorias" : "Los equipos se confirman al terminar la fase regular"
}

// Misma regla sobre las rondas que devuelve el panel (getRoundsForAdmin, que
// trae solo la fase regular y no marca la fase en cada ronda).
export function isRegularPhaseCompleteForRounds(rounds: ReadonlyArray<{ series: ReadonlyArray<{ status: string }> }>): boolean {
  return isRegularPhaseComplete(rounds.map((r) => ({ phase: "regular", series: r.series })))
}
