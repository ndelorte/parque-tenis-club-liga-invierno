// Server-only: historial de un jugador en todas las competencias. Solo lectura,
// con el cliente público (RLS) y solo columnas que el sitio ya publica: nunca
// player_private ni tablas de inscripción (R10).

import type { SupabaseClient } from "@supabase/supabase-js"
import { mayHaveTies, readTieChoices } from "@/lib/data/circuito/zoneTies"
import { fetchAllRows } from "@/lib/data/fetchAll"
import { isMissingColumnError } from "@/lib/playoffs/migration021"
import { createPublicClient } from "@/lib/supabase/public"
import { isUuid } from "@/lib/uuid"
import { adaptCircuito, type CircuitoRows } from "@/lib/players/history/adapters/circuito"
import { adaptInterparque, type InterparqueRows } from "@/lib/players/history/adapters/interparque"
import { adaptLiga, type LigaRows } from "@/lib/players/history/adapters/liga"
import { adaptMaster, type MasterRows } from "@/lib/players/history/adapters/master"
import { historialVacio } from "@/lib/players/history/adapters/shared"
import { unirHistoriales } from "@/lib/players/history/stats"
import type { HistorialJugador } from "@/lib/players/history/types"

// Sin tipos de tabla: varias no están en Database.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = SupabaseClient<any, any, any>

// `.in()` y `.or()` viajan en la URL: se pide de a tandas, cada una paginada.
const TANDA = 100

async function todas<T>(db: Db, table: string, columns: string, filtrar?: { or: string }): Promise<T[]> {
  const { data, error } = await fetchAllRows<T>((from, to) => {
    const query = db.from(table).select(columns)
    return (filtrar ? query.or(filtrar.or) : query).order("id").range(from, to)
  })
  if (error || !data) throw new Error(`No se pudo leer ${table}: ${error?.message ?? "sin datos"}`)
  return data
}

async function donde<T>(db: Db, table: string, columns: string, column: string, values: (string | null)[]): Promise<T[]> {
  const unicos = [...new Set(values.filter((v): v is string => !!v))]
  const out: T[] = []
  for (let i = 0; i < unicos.length; i += TANDA) {
    const tanda = unicos.slice(i, i + TANDA)
    const { data, error } = await fetchAllRows<T>((from, to) =>
      db.from(table).select(columns).in(column, tanda).order("id").range(from, to),
    )
    if (error || !data) throw new Error(`No se pudo leer ${table}: ${error?.message ?? "sin datos"}`)
    out.push(...data)
  }
  return out
}

const nombresDe = (db: Db, ids: (string | null)[]) =>
  donde<{ id: string; display_name: string }>(db, "players", "id, display_name", "id", ids)

async function leerCircuito(db: Db, playerId: string): Promise<CircuitoRows> {
  const propios = await todas<{ category_id: string }>(db, "circuito_participants", "category_id", {
    or: `player_id.eq.${playerId},player_2_id.eq.${playerId}`,
  })
  const categoryIds = propios.map((p) => p.category_id)
  const [categories, participants, matches] = await Promise.all([
    donde<CircuitoRows["categories"][number]>(db, "circuito_categories", "id, edition_id, name, type, draw_size", "id", categoryIds),
    donde<CircuitoRows["participants"][number]>(db, "circuito_participants", "id, category_id, player_id, player_2_id, display_name, seed", "category_id", categoryIds),
    // Con "*": is_retirement y third_set_is_super_tiebreak son de la migración 026.
    donde<CircuitoRows["matches"][number]>(db, "circuito_matches", "*", "category_id", categoryIds),
  ])
  const [editions, players] = await Promise.all([
    donde<CircuitoRows["editions"][number]>(db, "circuito_editions", "id, name, month, year", "id", categories.map((c) => c.edition_id)),
    nombresDe(db, participants.flatMap((p) => [p.player_id, p.player_2_id])),
  ])
  const years = new Map(editions.map((e) => [e.id, e.year]))
  const withTies = categories.filter((c) => mayHaveTies(years.get(c.edition_id) ?? 0, c.draw_size)).map((c) => c.id)
  return { editions, categories, participants, matches, players, tieChoices: await readTieChoices("category_id", withTies, db) }
}

const PARTIDOS_MASTER =
  "id, category_id, group_id, phase, match_order, participant_1_id, participant_2_id, winner_participant_id, scheduled_date, score, status"

// Sin la migración 025 no existe is_walkover: se lee sin ella.
async function columnasPartidosMaster(db: Db): Promise<string> {
  const { error } = await db.from("mid_master_matches").select("is_walkover").limit(1)
  if (!error) return `${PARTIDOS_MASTER}, is_walkover`
  if (isMissingColumnError(error)) return PARTIDOS_MASTER
  throw new Error(`No se pudo leer mid_master_matches: ${error.message}`)
}

async function leerMaster(db: Db, playerId: string): Promise<MasterRows> {
  const propios = await todas<{ category_id: string }>(db, "mid_master_participants", "category_id", {
    or: `player_id.eq.${playerId},player_2_id.eq.${playerId}`,
  })
  const categoryIds = propios.map((p) => p.category_id)
  const columnasPartidos = await columnasPartidosMaster(db)
  const [categories, groups, participants, matches] = await Promise.all([
    donde<MasterRows["categories"][number]>(db, "mid_master_categories", "id, edition_id, name, type", "id", categoryIds),
    donde<MasterRows["groups"][number]>(db, "mid_master_groups", "id, name", "category_id", categoryIds),
    donde<MasterRows["participants"][number]>(db, "mid_master_participants", "id, category_id, name, player_id, player_2_id", "category_id", categoryIds),
    donde<MasterRows["matches"][number]>(db, "mid_master_matches", columnasPartidos, "category_id", categoryIds),
  ])
  const [editions, players] = await Promise.all([
    donde<MasterRows["editions"][number]>(db, "mid_master_editions", "id, slug, name, year, status", "id", categories.map((c) => c.edition_id)),
    nombresDe(db, participants.flatMap((p) => [p.player_id ?? null, p.player_2_id ?? null])),
  ])
  return { editions, categories, groups, participants, matches, players }
}

const SERIES = "id, round_id, category_id, home_team_id, away_team_id, scheduled_date, status, is_general_walkover, winner_team_id"

async function leerLiga(db: Db, playerId: string): Promise<LigaRows> {
  const columnas = ["home_player_1_id", "home_player_2_id", "away_player_1_id", "away_player_2_id"]
  const [courtMatches, teamPlayers] = await Promise.all([
    todas<LigaRows["courtMatches"][number]>(
      db,
      "court_matches",
      `id, series_id, court_number, ${columnas.join(", ")}, score, winner_team_id, is_court_walkover`,
      { or: columnas.map((c) => `${c}.eq.${playerId}`).join(",") },
    ),
    todas<LigaRows["teamPlayers"][number]>(db, "team_players", "team_id, player_id, active", { or: `player_id.eq.${playerId}` }),
  ])
  const teamIds = teamPlayers.map((t) => t.team_id)
  const teams = await donde<{ id: string; category_id: string }>(db, "teams", "id, category_id", "id", teamIds)
  // Las series que jugó más las de las categorías de sus equipos (para la final).
  const [jugadas, deSusCategorias] = await Promise.all([
    donde<LigaRows["series"][number]>(db, "series", SERIES, "id", courtMatches.map((c) => c.series_id)),
    donde<LigaRows["series"][number]>(db, "series", SERIES, "category_id", teams.map((t) => t.category_id)),
  ])
  const series = [...new Map([...jugadas, ...deSusCategorias].map((s) => [s.id, s])).values()]
  const [rounds, categories, players] = await Promise.all([
    donde<LigaRows["rounds"][number]>(db, "rounds", "id, phase, name, round_number, scheduled_date", "id", series.map((s) => s.round_id)),
    donde<LigaRows["categories"][number]>(db, "categories", "id, tournament_id, name", "id", series.map((s) => s.category_id)),
    nombresDe(db, courtMatches.flatMap((c) => [c.home_player_1_id, c.home_player_2_id, c.away_player_1_id, c.away_player_2_id])),
  ])
  const tournaments = await donde<LigaRows["tournaments"][number]>(db, "tournaments", "id, name, season", "id", categories.map((c) => c.tournament_id))
  return { tournaments, categories, rounds, series, courtMatches, teamPlayers, players }
}

// null: falta la migración 024 (interparque_players.player_id).
async function leerInterparque(db: Db, playerId: string): Promise<InterparqueRows | null> {
  const { data, error } = await db.from("interparque_players").select("edition_id").eq("player_id", playerId)
  if (error) {
    if (isMissingColumnError(error)) return null
    throw new Error(`No se pudo leer interparque_players: ${error.message}`)
  }
  const editionIds = ((data ?? []) as { edition_id: string }[]).map((p) => p.edition_id)
  const [editions, players, matches] = await Promise.all([
    donde<InterparqueRows["editions"][number]>(db, "interparque_editions", "id, number, start_date", "id", editionIds),
    donde<InterparqueRows["players"][number]>(db, "interparque_players", "id, edition_id, first_name, last_name, is_champion, player_id", "edition_id", editionIds),
    donde<InterparqueRows["matches"][number]>(db, "interparque_matches", "id, edition_id, player_a_id, player_b_id, match_date, score, status, winner_player_id", "edition_id", editionIds),
  ])
  return { editions, players, matches }
}

// `playerId` es players.id. Lanza si falla una lectura: un historial a medias
// no puede pasar por completo.
export async function getPlayerHistory(playerId: string): Promise<HistorialJugador> {
  if (!isUuid(playerId)) return historialVacio()
  const db = createPublicClient() as unknown as Db
  const [circuito, master, liga, interparque] = await Promise.all([
    leerCircuito(db, playerId),
    leerMaster(db, playerId),
    leerLiga(db, playerId),
    leerInterparque(db, playerId),
  ])
  return unirHistoriales([
    adaptCircuito(circuito, playerId),
    adaptMaster(master, playerId),
    adaptLiga(liga, playerId),
    interparque ? adaptInterparque(interparque, playerId) : historialVacio(),
  ])
}
