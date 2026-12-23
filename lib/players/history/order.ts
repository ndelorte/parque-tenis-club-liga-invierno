// Orden del historial (R7): lo más reciente primero; dentro del mismo mes,
// torneo y categoría, el repechaje antes que el principal y después la ronda
// más avanzada primero. Empatados en la ronda (partidos de zona, o "sin
// determinar"), decide el número de ronda de la fuente y después la posición;
// el id solo desempata lo que la fuente no distingue. Total y determinista.

import type { Partido } from "./types"

// [año, mes, día]. Lo que no se sabe vale 0: queda después de lo fechado con
// más precisión dentro del mismo año o mes.
function partesFecha(valor: string): [number, number, number] {
  const [anio, mes = 0, dia = 0] = valor.split("-").map(Number)
  return [anio, mes, dia]
}

const comparar = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

export function compararPartidos(a: Partido, b: Partido): number {
  const [aa, am, ad] = partesFecha(a.fecha.orden ?? a.fecha.valor)
  const [ba, bm, bd] = partesFecha(b.fecha.orden ?? b.fecha.valor)
  return (
    ba - aa ||
    bm - am ||
    bd - ad ||
    comparar(a.torneo.id, b.torneo.id) ||
    comparar(a.categoria?.id ?? "", b.categoria?.id ?? "") ||
    // Al repechaje se llega perdiendo en el principal: es posterior. `avance`
    // es relativo a cada cuadro, solo se compara dentro del mismo.
    comparar(b.cuadro, a.cuadro) || // "repechaje" antes que "principal"
    b.instancia.avance - a.instancia.avance ||
    (b.secuencia.ronda ?? -1) - (a.secuencia.ronda ?? -1) ||
    (b.secuencia.posicion ?? -1) - (a.secuencia.posicion ?? -1) ||
    comparar(a.id, b.id)
  )
}

export function ordenarPartidos(partidos: readonly Partido[]): Partido[] {
  return [...partidos].sort(compararPartidos)
}
