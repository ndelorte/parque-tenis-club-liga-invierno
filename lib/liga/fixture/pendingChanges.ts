// Cambios sin guardar y resultado del guardado del fixture (panel de Fixture).
// Lógica pura: el componente solo la muestra.

export type ScheduleDraft = { date: string; time: string; savedDate: string; savedTime: string }

export function isDraftDirty(d: ScheduleDraft): boolean {
  return d.date !== d.savedDate || d.time !== d.savedTime
}

export function countPending(drafts: ReadonlyArray<ScheduleDraft>): number {
  return drafts.filter(isDraftDirty).length
}

export function pendingLabel(count: number): string {
  if (count <= 0) return "Sin cambios pendientes"
  return count === 1 ? "1 serie con cambios sin guardar" : `${count} series con cambios sin guardar`
}

export function confirmLeaveMessage(count: number, categoryName: string): string {
  const what = count === 1 ? "1 serie con día u hora sin guardar" : `${count} series con día u hora sin guardar`
  return `Hay ${what} en ${categoryName}. Si cambiás de categoría se pierden. ¿Cambiar igual?`
}

export type SaveOutcome = { seriesId: string; label: string; success: boolean; error?: string }

export type SaveSummary = {
  savedIds: string[]
  failedIds: string[]
  allSaved: boolean
  // Todas las que fallaron fue por sesión vencida ("No autorizado").
  unauthorized: boolean
  // Texto del error cuando algo falló; null si se guardó todo.
  message: string | null
}

export const UNAUTHORIZED_ERROR = "No autorizado"

export function summarizeSave(outcomes: ReadonlyArray<SaveOutcome>): SaveSummary {
  const failed = outcomes.filter((o) => !o.success)
  const savedIds = outcomes.filter((o) => o.success).map((o) => o.seriesId)
  const failedIds = failed.map((o) => o.seriesId)
  if (failed.length === 0) return { savedIds, failedIds, allSaved: true, unauthorized: false, message: null }

  const unauthorized = failed.every((o) => o.error === UNAUTHORIZED_ERROR)
  if (unauthorized) {
    return { savedIds, failedIds, allSaved: false, unauthorized, message: UNAUTHORIZED_ERROR }
  }
  const total = outcomes.length
  const reason = failed.find((o) => o.error && o.error !== UNAUTHORIZED_ERROR)?.error
  const names = failed.map((o) => o.label).join("; ")
  const head =
    savedIds.length === 0
      ? `No se pudo guardar ninguna de las ${total} series`
      : `Se ${savedIds.length === 1 ? "guardó 1 serie" : `guardaron ${savedIds.length} series`} y fallaron ${failed.length}`
  return {
    savedIds,
    failedIds,
    allSaved: false,
    unauthorized: false,
    message: `${head}: ${names}.${reason ? ` ${reason}` : ""} Las que fallaron quedan pendientes: revisalas y guardá de nuevo.`,
  }
}
