/**
 * Auditoría de datos de jugadores, de SOLO LECTURA y solo con la clave pública.
 * Dimensiona la identidad de jugadores y el historial: duplicados,
 * participantes sin vincular, partidos incompletos y qué parte se puede usar
 * para el cara a cara. El análisis está en lib/players/audit/.
 *
 * Escribe auditoria/jugadores-AAAA-MM-DD.md (tiene nombres de personas: la
 * carpeta está en .gitignore) y un resumen numérico por consola.
 *
 * Uso:
 *   npm run audit:jugadores
 */

import * as dotenv from "dotenv"
dotenv.config({ path: ".env.local" })

import { mkdirSync, writeFileSync } from "fs"
import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import { fetchAllRows } from "../lib/data/fetchAll"
import { buildReport } from "../lib/players/audit/report"
import type { AuditData, TableRead } from "../lib/players/audit/types"
import { log, ok } from "./lib/utils"

const DIR = "auditoria"

function publicClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) {
    throw new Error("Faltan NEXT_PUBLIC_SUPABASE_URL y/o NEXT_PUBLIC_SUPABASE_ANON_KEY en .env.local")
  }
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } })
}

async function read<T>(db: SupabaseClient, table: string, columns: string): Promise<TableRead<T>> {
  const { data, error } = await fetchAllRows<T>((from, to) => db.from(table).select(columns).order("id").range(from, to))
  return data ? { rows: data, error: null } : { rows: null, error: error?.message || "error desconocido" }
}

async function readAll(db: SupabaseClient): Promise<AuditData> {
  return {
    players: await read(db, "players", "id, display_name, active"),
    circuitoEditions: await read(db, "circuito_editions", "id, name, year, month"),
    circuitoCategories: await read(db, "circuito_categories", "id, edition_id, name, type, sort_order"),
    circuitoParticipants: await read(db, "circuito_participants", "id, category_id, player_id, player_2_id, display_name, seed"),
    circuitoMatches: await read(
      db,
      "circuito_matches",
      "id, category_id, bracket, round_number, position, zone, participant_a_id, participant_b_id, score, winner_id, is_walkover, scheduled_date",
    ),
    // mid_master_* (salvo ediciones) no está creado por ninguna migración: se
    // piden todas las columnas para no depender de nombres que no se pueden verificar.
    mmEditions: await read(db, "mid_master_editions", "id, slug, name, year"),
    mmCategories: await read(db, "mid_master_categories", "*"),
    mmParticipants: await read(db, "mid_master_participants", "*"),
    mmMatches: await read(db, "mid_master_matches", "*"),
    interparqueEditions: await read(db, "interparque_editions", "id, number"),
    interparquePlayers: await read(db, "interparque_players", "id, edition_id, first_name, last_name"),
    interparqueMatches: await read(db, "interparque_matches", "id, player_a_id, player_b_id, winner_player_id, score"),
    tournaments: await read(db, "tournaments", "id, name, season"),
    categories: await read(db, "categories", "id, tournament_id"),
    series: await read(db, "series", "id, category_id"),
    courtMatches: await read(
      db,
      "court_matches",
      "id, series_id, home_player_1_id, home_player_2_id, away_player_1_id, away_player_2_id, score, winner_team_id, is_court_walkover",
    ),
  }
}

async function main() {
  const data = await readAll(publicClient())
  const reads = Object.values(data) as Array<TableRead<unknown>>
  // Si no se leyó nada es un problema de conexión o de claves, no un informe.
  if (reads.every((r) => r.error !== null)) {
    throw new Error(`No se pudo leer ninguna tabla: ${reads[0].error}`)
  }

  const date = new Date().toLocaleDateString("sv-SE") // AAAA-MM-DD, hora local
  const { markdown, summary } = buildReport(data, date)
  mkdirSync(DIR, { recursive: true })
  const file = `${DIR}/jugadores-${date}.md`
  writeFileSync(file, markdown)

  summary.forEach((line) => log(line))
  ok(`Informe: ${file}`)
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})
