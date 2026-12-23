// Común a los adaptadores. Puro.

import { scoreFromWinnerSide } from "@/lib/circuito/scoreFromWinnerSide"
import { normalizeScore } from "@/lib/tournament/parseScore"
import type { HistorialJugador, Instancia, Jugador, Partido, TipoInstancia } from "../types"

export const PRIMER_ANIO = 2024 // R6

export function historialVacio(): HistorialJugador {
  return { partidos: [], logros: [], rondas: [] }
}

const AVANCE: Record<TipoInstancia, number> = {
  final: 100,
  semifinal: 99,
  tercer_puesto: 99,
  cuartos: 98,
  octavos: 97,
  eliminatoria: 96,
  puesto: 10,
  zona: 10,
  fecha: 10,
  sin_determinar: 0,
}

export function instancia(tipo: TipoInstancia, etiqueta: string): Instancia {
  return { tipo, etiqueta, avance: AVANCE[tipo] }
}

export const SIN_DETERMINAR: Instancia = instancia("sin_determinar", "Sin determinar")

// A2: marcador que no llega a un partido terminado (abandono o dato mal
// cargado). No decide nada: solo marca. Un set es 6-0..6-4, 7-5 o 7-6; el
// tercero puede ser además un super tie-break.
export function marcadorIncompleto(score: string | null): boolean {
  if (!score?.trim()) return true
  const sets = normalizeScore(score).split(" ")
  if (sets.length < 2 || sets.length > 3) return true
  let ganadosA = 0
  let ganadosB = 0
  for (const [i, set] of sets.entries()) {
    const m = /^(\d+)-(\d+)(\(\d+\))?$/.exec(set.replace(/^\[(.*)\]$/, "$1"))
    if (!m) return true
    const [a, b] = [Number(m[1]), Number(m[2])]
    const [alto, bajo] = [Math.max(a, b), Math.min(a, b)]
    const completo = (alto === 6 && bajo <= 4) || (alto === 7 && (bajo === 5 || bajo === 6))
    // Super tie-break: lo que no es un set y tiene 2 de diferencia desde 7
    // (mismo criterio que parseCircuitoScore), o el "1-0" con que se anota.
    const superTiebreak = i === 2 && ((alto >= 7 && alto - bajo >= 2) || (alto === 1 && bajo === 0))
    if (!completo && !superTiebreak) return true
    if (a > b) ganadosA++
    else ganadosB++
  }
  return Math.max(ganadosA, ganadosB) < 2
}

type MarcadorMostrado = Pick<Partido, "marcador" | "posicionEnMarcador">

// Como lo muestran Liga y Mid / Final Master: el texto guardado, lado A primero.
export function marcadorGuardado(score: string | null, soyB: boolean): MarcadorMostrado {
  return { marcador: score?.trim() ? score : "", posicionEnMarcador: soyB ? 2 : 1 }
}

// Como lo muestran Circuito e Interparque: contado desde el lado del ganador.
export function marcadorDesdeElGanador(score: string | null, ganoB: boolean, soyB: boolean): MarcadorMostrado {
  const marcador = scoreFromWinnerSide(score, ganoB ? "b" : "a")
  // Si no se puede interpretar, el sitio deja el texto como está, sin girar.
  const girado = ganoB && marcador !== score
  return { marcador, posicionEnMarcador: soyB !== girado ? 2 : 1 }
}

// Jugadores de un participante (Circuito y Mid/Final Master): con ficha
// vinculada, su display_name; sin ficha, la parte del nombre del participante.
export function jugadoresDeParticipante(
  participante: { player_id?: string | null; player_2_id?: string | null; nombre: string },
  modalidad: "single" | "dobles",
  nombres: ReadonlyMap<string, string>,
): Jugador[] {
  const ids = [participante.player_id ?? null, participante.player_2_id ?? null]
  if (modalidad === "single") {
    return [{ playerId: ids[0], nombre: participante.nombre }]
  }
  const partes = participante.nombre.split("/").map((p) => p.trim()).filter(Boolean)
  // Sin separador no se puede saber quién es la persona sin ficha.
  if (partes.length < 2 && !ids[0] && !ids[1]) return [{ playerId: null, nombre: participante.nombre }]

  return ids.flatMap((playerId, i): Jugador[] => {
    const nombre = (playerId ? nombres.get(playerId) : undefined) ?? partes[i]
    return nombre ? [{ playerId, nombre }] : []
  })
}
