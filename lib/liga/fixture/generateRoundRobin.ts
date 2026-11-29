// Fase regular de la Liga: todos contra todos, solo ida o ida y vuelta.
// Lógica pura (sin UI ni Supabase). Método del círculo (tablas de Berger):
// un equipo queda fijo y los demás rotan una posición por fecha.
//
// Reglas de la decisión del organizador (29/11/2026):
// - Cantidad impar de equipos: en cada fecha uno queda libre, rotando. El libre
//   no tiene serie esa fecha.
// - Ida y vuelta: la segunda rueda repite los cruces con local y visitante
//   invertidos.
// Nada más se infiere: no hay día ni hora (se cargan después desde el panel).

export type FixtureLegs = 1 | 2

export type FixtureSeriesPlan = {
  homeTeamId: string
  awayTeamId: string
}

export type FixtureRoundPlan = {
  /** Número de la fecha, desde 1 y correlativo en las dos ruedas. */
  number: number
  /** Nombre que se muestra: "Fecha 1", "Fecha 2"… */
  name: string
  series: FixtureSeriesPlan[]
  /** Equipo que queda libre en la fecha (solo con cantidad impar). */
  byeTeamId: string | null
}

export function roundName(number: number): string {
  return `Fecha ${number}`
}

/** Cuántas fechas y series se crean para una cantidad de equipos y de vueltas. */
export function fixtureTotals(teamCount: number, legs: FixtureLegs): { rounds: number; series: number } {
  const roundsPerLeg = teamCount % 2 === 0 ? teamCount - 1 : teamCount
  const seriesPerLeg = (teamCount * (teamCount - 1)) / 2
  return { rounds: roundsPerLeg * legs, series: seriesPerLeg * legs }
}

export function generateRoundRobin(teamIds: readonly string[], legs: FixtureLegs): FixtureRoundPlan[] {
  if (legs !== 1 && legs !== 2) throw new Error("Las vueltas tienen que ser 1 o 2")
  if (teamIds.length < 2) throw new Error("Hacen falta al menos 2 equipos")
  if (new Set(teamIds).size !== teamIds.length) throw new Error("Hay equipos repetidos")

  // Con cantidad impar se suma un "libre" (null) para completar el círculo.
  const slots: Array<string | null> = [...teamIds]
  if (slots.length % 2 === 1) slots.push(null)
  const size = slots.length
  const fixedIndex = size - 1
  const rotating = size - 1 // posiciones 0..size-2 rotan

  const firstLeg: Array<{ series: FixtureSeriesPlan[]; byeTeamId: string | null }> = []

  for (let r = 0; r < rotating; r++) {
    const series: FixtureSeriesPlan[] = []
    let byeTeamId: string | null = null

    // El fijo juega contra el que ocupa la posición r. Alterna local/visitante
    // fecha a fecha.
    const fixed = slots[fixedIndex]
    const opponent = slots[r]
    if (fixed === null || opponent === null) {
      byeTeamId = (fixed ?? opponent) as string
    } else {
      series.push(r % 2 === 1 ? { homeTeamId: fixed, awayTeamId: opponent } : { homeTeamId: opponent, awayTeamId: fixed })
    }

    // Resto de los cruces: (r + k) contra (r - k), módulo la cantidad rotante.
    // El primero es local: reparte local/visitante parejo entre las fechas.
    for (let k = 1; k < size / 2; k++) {
      const home = slots[(r + k) % rotating]
      const away = slots[(((r - k) % rotating) + rotating) % rotating]
      if (home === null || away === null) {
        byeTeamId = (home ?? away) as string
      } else {
        series.push({ homeTeamId: home, awayTeamId: away })
      }
    }

    firstLeg.push({ series, byeTeamId })
  }

  const plans: FixtureRoundPlan[] = firstLeg.map((round, i) => ({
    number: i + 1,
    name: roundName(i + 1),
    series: round.series,
    byeTeamId: round.byeTeamId,
  }))

  if (legs === 2) {
    firstLeg.forEach((round, i) => {
      const number = firstLeg.length + i + 1
      plans.push({
        number,
        name: roundName(number),
        series: round.series.map((s) => ({ homeTeamId: s.awayTeamId, awayTeamId: s.homeTeamId })),
        byeTeamId: round.byeTeamId,
      })
    })
  }

  return plans
}
