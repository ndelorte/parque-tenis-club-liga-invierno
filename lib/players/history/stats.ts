// Cálculos sobre el historial normalizado de un jugador. Puro.
// Las reglas (R1-R10) y lo que queda abierto están en
// product/historial-jugador.md.

import { compararPartidos, ordenarPartidos } from "./order"
import type { Competencia, Contexto, HistorialJugador, Logro, Modalidad, Partido } from "./types"

export interface Filtro {
  competencia?: Competencia
  modalidad?: Modalidad
  anio?: number // año de la fecha del partido
}

export function filtrarPartidos(partidos: readonly Partido[], filtro: Filtro): Partido[] {
  return partidos.filter(
    (p) =>
      (!filtro.competencia || p.competencia === filtro.competencia) &&
      (!filtro.modalidad || p.modalidad === filtro.modalidad) &&
      (!filtro.anio || Number(p.fecha.valor.slice(0, 4)) === filtro.anio),
  )
}

export interface Marca {
  ganados: number
  perdidos: number
}

export interface Record3 {
  single: Marca
  dobles: Marca
  total: Marca
}

// R3: single, dobles y total.
export function calcularRecord(partidos: readonly Partido[]): Record3 {
  const record: Record3 = {
    single: { ganados: 0, perdidos: 0 },
    dobles: { ganados: 0, perdidos: 0 },
    total: { ganados: 0, perdidos: 0 },
  }
  for (const p of partidos) {
    if (p.esWO) continue // R5
    const campo = p.resultado === "ganado" ? "ganados" : "perdidos"
    record[p.modalidad][campo]++
    record.total[campo]++
  }
  return record
}

const incluye = (lado: Partido["ladoRival"], playerId: string) => lado.some((j) => j.playerId === playerId)

export interface CaraACara {
  record: Record3 // desde el punto de vista del jugador del historial
  partidos: Partido[] // en lados opuestos, single o dobles
  juntos: Partido[] // compañeros: no son cara a cara
}

// R2. `partidos` es el historial del primer jugador.
export function caraACara(partidos: readonly Partido[], rivalId: string): CaraACara {
  const enContra = ordenarPartidos(partidos.filter((p) => !p.esWO && incluye(p.ladoRival, rivalId)))
  return {
    record: calcularRecord(enContra),
    partidos: enContra,
    juntos: ordenarPartidos(partidos.filter((p) => !p.esWO && incluye(p.ladoPropio, rivalId))),
  }
}

export interface Rival {
  playerId: string
  nombre: string
  partidos: number
  ganados: number
  perdidos: number
}

// Solo rivales con ficha: sin ella no hay forma de saber que es la misma persona.
export function rivalesFrecuentes(partidos: readonly Partido[], limite = 5): Rival[] {
  const rivales = new Map<string, Rival>()
  for (const p of ordenarPartidos(partidos)) {
    for (const j of p.ladoRival) {
      if (!j.playerId || p.esWO) continue
      const r = rivales.get(j.playerId) ?? { playerId: j.playerId, nombre: j.nombre, partidos: 0, ganados: 0, perdidos: 0 }
      r.partidos++
      if (p.resultado === "ganado") r.ganados++
      else r.perdidos++
      rivales.set(j.playerId, r)
    }
  }
  return [...rivales.values()]
    .sort((a, b) => b.partidos - a.partidos || a.nombre.localeCompare(b.nombre) || a.playerId.localeCompare(b.playerId))
    .slice(0, limite)
}

export interface Rachas {
  actual: { resultado: Partido["resultado"]; cantidad: number } | null
  mejorVictorias: number
}

export function calcularRachas(partidos: readonly Partido[]): Rachas {
  // Del más viejo al más nuevo.
  const cronologico = ordenarPartidos(partidos.filter((p) => !p.esWO)).reverse()
  let resultado: Partido["resultado"] | null = null
  let cantidad = 0
  let mejorVictorias = 0
  for (const p of cronologico) {
    cantidad = p.resultado === resultado ? cantidad + 1 : 1
    resultado = p.resultado
    if (resultado === "ganado") mejorVictorias = Math.max(mejorVictorias, cantidad)
  }
  const actual = resultado ? { resultado, cantidad } : null
  return { actual, mejorVictorias }
}

export interface OpcionesPalmares {
  repechajeCuentaComoTitulo?: boolean // no lo es (Nico, 2026-12-30)
}

export interface Palmares {
  titulos: Logro[]
  finales: Logro[] // finales perdidas y el segundo de un todos contra todos sin final
  campeonRepechaje: Logro[]
  mejorRonda: Contexto | null // solo sin títulos ni finales (R8)
}

const masReciente = (a: Pick<Contexto, "fecha">, b: Pick<Contexto, "fecha">) =>
  (b.fecha.orden ?? b.fecha.valor).localeCompare(a.fecha.orden ?? a.fecha.valor)

export function calcularPalmares(historial: HistorialJugador, opciones: OpcionesPalmares = {}): Palmares {
  const logros = [...historial.logros].sort(masReciente)
  const campeonRepechaje = logros.filter((l) => l.tipo === "campeon_repechaje")
  const titulos = logros.filter(
    (l) => l.tipo === "campeon" || (opciones.repechajeCuentaComoTitulo && l.tipo === "campeon_repechaje"),
  )
  const finales = logros.filter((l) => l.tipo === "finalista" || l.tipo === "subcampeon")

  let mejorRonda: Contexto | null = null
  if (titulos.length === 0 && finales.length === 0) {
    // El repechaje no compite con el cuadro principal: solo si no hay otra.
    const principales = historial.rondas.filter((r) => r.cuadro === "principal")
    const candidatas = principales.length > 0 ? principales : historial.rondas
    mejorRonda =
      [...candidatas].sort(
        (a, b) => b.instancia.avance - a.instancia.avance || masReciente(a, b) || a.torneo.id.localeCompare(b.torneo.id),
      )[0] ?? null
  }

  return { titulos, finales, campeonRepechaje, mejorRonda }
}

// Junta lo que devolvió cada adaptador y ordena los partidos (R7).
export function unirHistoriales(historiales: readonly HistorialJugador[]): HistorialJugador {
  return {
    partidos: historiales.flatMap((h) => h.partidos).sort(compararPartidos),
    logros: historiales.flatMap((h) => h.logros),
    rondas: historiales.flatMap((h) => h.rondas),
  }
}

// R4: el repechaje se etiqueta junto al nombre del torneo.
export function etiquetaTorneo(c: Pick<Contexto, "torneo"> & { cuadro?: Contexto["cuadro"] }): string {
  return c.cuadro === "repechaje" ? `${c.torneo.nombre} (repechaje)` : c.torneo.nombre
}
