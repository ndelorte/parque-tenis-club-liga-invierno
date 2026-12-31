import { lostScheduleMessage } from "@/lib/circuito/matchSchedule"

type Result = { ok: true } | { ok: false; error: string; lostSchedule?: string[] }

/**
 * Acciones que pueden borrar partidos ya programados (H2): el servidor no cambia nada y
 * devuelve cuáles; acá se pregunta y, si se acepta, se repite con `confirmed`. Lo aceptado
 * vale para los reintentos de la misma acción (por ejemplo, después de un empate).
 */
export function askBeforeLosingSchedule<Args extends unknown[], R extends Result>(
  run: (confirmed: boolean, ...args: Args) => Promise<R>,
): (...args: Args) => Promise<R> {
  let confirmed = false
  return async (...args) => {
    const result = await run(confirmed, ...args)
    if (result.ok || !result.lostSchedule || !window.confirm(lostScheduleMessage(result.lostSchedule))) return result
    confirmed = true
    return run(confirmed, ...args)
  }
}
