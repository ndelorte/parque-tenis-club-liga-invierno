// Interparque: single, todos contra todos por edición. No tiene rondas ni
// finales. El W.O. es la marca del panel (migración 039): del score no se infiere (OQ-56).
// El campeón es el que marca el panel (interparque_players.is_champion).

import { editionLabel } from "@/lib/interparque/editions"
import type { Contexto, Fecha, HistorialJugador, Jugador } from "../types"
import { PRIMER_ANIO, historialVacio, instancia, marcadorDesdeElGanador, marcadorIncompleto } from "./shared"

export interface InterparqueRows {
  editions: { id: string; number: number; start_date: string }[]
  players: {
    id: string
    edition_id: string
    first_name: string
    last_name: string
    is_champion: boolean
    player_id?: string | null // migración 024
  }[]
  matches: {
    id: string
    edition_id: string
    player_a_id: string
    player_b_id: string
    match_date: string | null
    score: string | null
    status: string
    winner_player_id: string | null
    is_walkover?: boolean // ausente sin la migración 039
  }[]
}

export function adaptInterparque(rows: InterparqueRows, playerId: string): HistorialJugador {
  const out = historialVacio()
  const porId = new Map(rows.players.map((p) => [p.id, p]))
  const propios = new Set(rows.players.filter((p) => p.player_id === playerId).map((p) => p.id))
  const lado = (id: string): Jugador[] => {
    const p = porId.get(id)
    return p ? [{ playerId: p.player_id ?? null, nombre: `${p.first_name} ${p.last_name}` }] : []
  }

  for (const edition of rows.editions) {
    const anio = Number(edition.start_date.slice(0, 4))
    if (anio < PRIMER_ANIO) continue
    const base = {
      competencia: "interparque" as const,
      modalidad: "single" as const,
      torneo: { id: edition.id, nombre: editionLabel(edition.number), anio },
      categoria: null,
      cuadro: "principal" as const,
    }

    for (const p of rows.players) {
      if (p.edition_id !== edition.id || !propios.has(p.id) || !p.is_champion) continue
      const fecha: Fecha = { valor: String(anio), precision: "anio" }
      out.logros.push({ ...base, fecha, tipo: "campeon", porEquipo: false })
    }

    for (const m of rows.matches) {
      if (m.edition_id !== edition.id) continue
      const soyA = propios.has(m.player_a_id)
      if (!soyA && !propios.has(m.player_b_id)) continue
      const fecha: Fecha = m.match_date
        ? { valor: m.match_date.slice(0, 10), precision: "dia" }
        : { valor: String(anio), precision: "anio" }
      const contexto: Contexto = { ...base, fecha, instancia: instancia("fecha", "Todos contra todos") }
      out.rondas.push(contexto)

      const ganoB = m.winner_player_id === m.player_b_id
      if (m.is_walkover) continue // R5
      if (m.status !== "completed" || (!ganoB && m.winner_player_id !== m.player_a_id)) continue
      out.partidos.push({
        ...contexto,
        id: `interparque:${m.id}`,
        ladoPropio: lado(soyA ? m.player_a_id : m.player_b_id),
        ladoRival: lado(soyA ? m.player_b_id : m.player_a_id),
        ...marcadorDesdeElGanador(m.score, ganoB, !soyA),
        secuencia: { ronda: null, posicion: null },
        resultado: ganoB === !soyA ? "ganado" : "perdido",
        esWO: false,
        marcadorIncompleto: marcadorIncompleto(m.score),
      })
    }
  }

  return out
}
