// Orden de las series de un equipo: por día (las que no tienen día, al final)
// y, a igual día o sin día, por número de fecha. Así, con el fixture recién
// generado y todo sin día, "Próximas fechas" sale Fecha 1, 2, 3…
// La base ya ordena por día con los null al final; esto desempata de forma
// estable.

type Sortable = {
  scheduled_date?: string | null
  round?: { round_number: number } | null
}

export function sortSeriesBySchedule<T extends Sortable>(series: readonly T[]): T[] {
  return [...series].sort((a, b) => {
    const aDate = a.scheduled_date ?? ""
    const bDate = b.scheduled_date ?? ""
    if (!!aDate !== !!bDate) return aDate ? -1 : 1
    if (aDate !== bDate) return aDate < bDate ? -1 : 1
    return (a.round?.round_number ?? 0) - (b.round?.round_number ?? 0)
  })
}
