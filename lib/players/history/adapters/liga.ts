// Liga (Invierno y Verano). Cada cancha de una serie es un partido de dobles.
// El título es de equipo: sale de la serie de fase "final" (mismo criterio que
// getChampionForCategory, lib/data/playoffs.ts) y del plantel (team_players).
// El podio cargado a mano (categories.manual_*) es texto libre: no se usa.

import type { Contexto, Fecha, HistorialJugador, Instancia, Jugador } from "../types"
import {
  PRIMER_ANIO,
  SIN_DETERMINAR,
  historialVacio,
  instancia,
  marcadorIncompleto,
  marcadorGuardado,
} from "./shared"

export interface LigaRows {
  tournaments: { id: string; name: string; season: number }[]
  categories: { id: string; tournament_id: string; name: string }[]
  rounds: { id: string; phase: string; name: string; round_number: number; scheduled_date: string | null }[]
  series: {
    id: string
    round_id: string
    category_id: string
    home_team_id: string
    away_team_id: string
    scheduled_date: string | null
    status: string
    is_general_walkover: boolean
    winner_team_id: string | null
  }[]
  courtMatches: {
    id: string
    series_id: string
    court_number: number
    home_player_1_id: string | null
    home_player_2_id: string | null
    away_player_1_id: string | null
    away_player_2_id: string | null
    score: string | null
    winner_team_id: string | null
    is_court_walkover: boolean
  }[]
  teamPlayers: { team_id: string; player_id: string; active: boolean }[]
  players: { id: string; display_name: string }[]
}

function instanciaDe(round: { phase: string; name: string }): Instancia {
  switch (round.phase) {
    case "regular":
      return instancia("fecha", round.name)
    case "quarterfinal":
      return instancia("cuartos", "Cuartos de final")
    case "semifinal":
      return instancia("semifinal", "Semifinales")
    case "final":
      return instancia("final", "Final")
    case "third_place":
      return instancia("tercer_puesto", "Tercer puesto")
    case "placement":
      return instancia("puesto", round.name || "Partido por puesto")
    default:
      return SIN_DETERMINAR
  }
}

export function adaptLiga(rows: LigaRows, playerId: string): HistorialJugador {
  const out = historialVacio()
  const nombres = new Map(rows.players.map((p) => [p.id, p.display_name]))
  const torneos = new Map(rows.tournaments.map((t) => [t.id, t]))
  const categorias = new Map(rows.categories.map((c) => [c.id, c]))
  const rondas = new Map(rows.rounds.map((r) => [r.id, r]))
  const series = new Map(rows.series.map((s) => [s.id, s]))
  const equipos = new Set(rows.teamPlayers.filter((t) => t.player_id === playerId && t.active).map((t) => t.team_id))

  function contextoDe(serie: LigaRows["series"][number]): Contexto | null {
    const category = categorias.get(serie.category_id)
    const tournament = category && torneos.get(category.tournament_id)
    const round = rondas.get(serie.round_id)
    if (!category || !tournament || !round) return null
    const dia = serie.scheduled_date ?? round.scheduled_date
    const fecha: Fecha = dia
      ? { valor: dia.slice(0, 10), precision: "dia" }
      : { valor: String(tournament.season), precision: "anio" }
    // R6: por la fecha del partido y, sin fecha, por la temporada.
    if (Number(fecha.valor.slice(0, 4)) < PRIMER_ANIO) return null
    return {
      competencia: "liga",
      modalidad: "dobles",
      torneo: { id: tournament.id, nombre: tournament.name, anio: tournament.season },
      categoria: { id: category.id, nombre: category.name },
      cuadro: "principal",
      instancia: instanciaDe(round),
      fecha,
    }
  }

  const lado = (ids: (string | null)[]): Jugador[] =>
    ids.flatMap((id) => (id ? [{ playerId: id, nombre: nombres.get(id) ?? "Sin nombre" }] : []))

  for (const court of rows.courtMatches) {
    const local = [court.home_player_1_id, court.home_player_2_id]
    const visita = [court.away_player_1_id, court.away_player_2_id]
    const soyLocal = local.includes(playerId)
    if (!soyLocal && !visita.includes(playerId)) continue
    const serie = series.get(court.series_id)
    const contexto = serie && contextoDe(serie)
    if (!serie || !contexto) continue
    out.rondas.push(contexto)

    // R5: WO de cancha, WO general o serie dada por WO.
    if (court.is_court_walkover || serie.is_general_walkover || serie.status === "walkover") continue
    const ganoLocal = court.winner_team_id === serie.home_team_id
    if (!ganoLocal && court.winner_team_id !== serie.away_team_id) continue
    const [propio, otro] = soyLocal ? [local, visita] : [visita, local]
    out.partidos.push({
      ...contexto,
      id: `liga:${court.id}`,
      ladoPropio: lado(propio),
      ladoRival: lado(otro),
      ...marcadorGuardado(court.score, !soyLocal),
      secuencia: { ronda: rondas.get(serie.round_id)!.round_number, posicion: court.court_number },
      resultado: ganoLocal === soyLocal ? "ganado" : "perdido",
      esWO: false,
      marcadorIncompleto: marcadorIncompleto(court.score),
    })
  }

  // Título o final de equipo, haya jugado o no la final (R9 incluido).
  for (const serie of rows.series) {
    const equipo = [serie.home_team_id, serie.away_team_id].find((id) => equipos.has(id))
    if (!equipo) continue
    const contexto = contextoDe(serie)
    if (contexto?.instancia.tipo !== "final") continue
    out.rondas.push(contexto)
    if (serie.winner_team_id !== serie.home_team_id && serie.winner_team_id !== serie.away_team_id) continue
    const { competencia, modalidad, torneo, categoria, fecha } = contexto
    const tipo = serie.winner_team_id === equipo ? "campeon" : "finalista"
    out.logros.push({ competencia, modalidad, torneo, categoria, fecha, tipo, porEquipo: true })
  }

  return out
}
