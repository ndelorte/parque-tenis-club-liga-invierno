// Decisión del club (2026-12-03): "Dar por terminada la fase regular" cancela de
// una todas las series regulares que quedaron sin resultado. Una serie cancelada
// cuenta como terminada (OQ-V3-03, lib/playoffs/regularPhase.ts) y no suma en la
// tabla (solo cuentan completed y walkover). Lógica pura: la usan la action
// closeRegularPhase y el panel de playoffs.

export type RegularSeriesLike = { id: string; status: string }

// Series que ya tienen un resultado cargado (cuentan en la tabla).
const WITH_RESULT = ["completed", "walkover"]
// Series que no se tocan: con resultado o ya canceladas.
const FINISHED = [...WITH_RESULT, "cancelled"]

export const CLOSE_NO_SERIES = "Esta categoría todavía no tiene fixture de fase regular."
export const CLOSE_NO_RESULTS =
  "Todavía no hay ningún resultado cargado: la fase regular no empezó, así que no hay nada para dar por terminado."
export const CLOSE_ALREADY_DONE = "La fase regular ya terminó: no quedan series sin resultado."

export type CloseRegularPhasePlan = {
  // Series regulares que se cancelarían (ids).
  toCancel: string[]
  // Series regulares con resultado cargado.
  withResult: number
  // Se puede cerrar: hay series, alguna tiene resultado y queda alguna sin resultado.
  canClose: boolean
  // Por qué no se puede cerrar (null si se puede).
  reason: string | null
}

export function planCloseRegularPhase(series: ReadonlyArray<RegularSeriesLike>): CloseRegularPhasePlan {
  const toCancel = series.filter((s) => !FINISHED.includes(s.status)).map((s) => s.id)
  const withResult = series.filter((s) => WITH_RESULT.includes(s.status)).length
  const reason =
    series.length === 0
      ? CLOSE_NO_SERIES
      : withResult === 0
        ? CLOSE_NO_RESULTS
        : toCancel.length === 0
          ? CLOSE_ALREADY_DONE
          : null
  return { toCancel, withResult, canClose: reason === null, reason }
}
