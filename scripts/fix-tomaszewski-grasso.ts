/**
 * Deshace la unificación equivocada de "Nicolas Tomaszewski" dentro de la ficha
 * de "Grasso Gaston" (son dos personas distintas). La unificación movió a la
 * ficha de Grasso las inscripciones, los puntos y el equipo de Liga de
 * Tomaszewski, y en Belgrado Open (Caballeros Intermedia single) Grasso quedó
 * figurando dos veces.
 *
 * Qué hace con --apply:
 *  1. Reactiva la ficha de Tomaszewski.
 *  2. Le devuelve sus 2 inscripciones (Paris Open y Belgrado Open, Caballeros
 *     Intermedia single) y su equipo/canchas de la Liga (Grasso no tiene equipo).
 *  3. Recalcula el ranking de esas 2 categorías desde los resultados (los puntos
 *     de Paris Open vuelven a Tomaszewski).
 *
 * Uso:
 *   npx tsx scripts/fix-tomaszewski-grasso.ts             → informe (no escribe)
 *   npx tsx scripts/fix-tomaszewski-grasso.ts --apply     → corrige
 */

import * as dotenv from "dotenv"
dotenv.config({ path: ".env.local" })

import { createAdminClient } from "./lib/db"
import { parseArgs, log, ok } from "./lib/utils"
import { recalculateAndPersistCircuitRanking } from "../lib/data/circuito/ranking"

const GRASSO_ID = "94926982-f20a-43e8-9e92-14a856a58c62"
const TOMASZEWSKI_ID = "74fe841c-8d2a-4c20-8cad-34db73ae9519"
// Inscripciones que eran de Tomaszewski (creadas con su ficha, antes de la unificación).
const TOMASZEWSKI_PARTICIPANT_IDS = [
  "a1dae0e0-7cf7-47a8-8bc4-8e07bdf2a64e", // Paris Open — Caballeros Intermedia single
  "2314f051-7198-4685-80b4-eef868815f3f", // Belgrado Open — Caballeros Intermedia single (seed 7)
]
const COURT_COLUMNS = ["home_player_1_id", "home_player_2_id", "away_player_1_id", "away_player_2_id"] as const

async function main() {
  const apply = parseArgs(process.argv.slice(2))["apply"] === true
  const db = createAdminClient()

  const { data: players, error: playersError } = await db
    .from("players")
    .select("id, display_name, active")
    .in("id", [GRASSO_ID, TOMASZEWSKI_ID])
  if (playersError) throw new Error(playersError.message)
  const tomaszewski = players?.find((p) => p.id === TOMASZEWSKI_ID)
  const grasso = players?.find((p) => p.id === GRASSO_ID)
  if (!tomaszewski || !grasso) throw new Error("No se encontraron las dos fichas.")
  log(`Ficha a restaurar: «${tomaszewski.display_name}» (activa: ${tomaszewski.active})`)
  log(`Ficha que queda como está: «${grasso.display_name}»`)

  const { data: participants, error: participantsError } = await db
    .from("circuito_participants")
    .select("id, display_name, player_id, player_2_id, category_id")
    .in("id", TOMASZEWSKI_PARTICIPANT_IDS)
  if (participantsError) throw new Error(participantsError.message)
  if (participants?.length !== TOMASZEWSKI_PARTICIPANT_IDS.length) throw new Error("No se encontraron las 2 inscripciones.")
  for (const p of participants) {
    if (p.player_2_id) throw new Error(`La inscripción ${p.id} es de dobles: no se toca.`)
    if (p.player_id !== GRASSO_ID && p.player_id !== TOMASZEWSKI_ID) {
      throw new Error(`La inscripción ${p.id} ya apunta a otra ficha: revisar a mano.`)
    }
    log(`• Inscripción ${p.id.slice(0, 8)} «${p.display_name}» → «${tomaszewski.display_name}»`)
  }

  const { data: teamRows, error: teamError } = await db.from("team_players").select("id").eq("player_id", GRASSO_ID)
  if (teamError) throw new Error(teamError.message)
  log(`• Equipos de Liga a devolver: ${teamRows?.length ?? 0}`)

  if (!apply) return log("\nInforme solamente. Para corregir: --apply")

  const must = async (op: PromiseLike<{ error: { message: string } | null }>, what: string) => {
    const { error } = await op
    if (error) throw new Error(`${what}: ${error.message}`)
  }

  await must(db.from("players").update({ active: true }).eq("id", TOMASZEWSKI_ID), "Reactivando la ficha")
  await must(
    db
      .from("circuito_participants")
      .update({ player_id: TOMASZEWSKI_ID, display_name: tomaszewski.display_name })
      .in("id", TOMASZEWSKI_PARTICIPANT_IDS),
    "Devolviendo inscripciones",
  )
  await must(db.from("team_players").update({ player_id: TOMASZEWSKI_ID }).eq("player_id", GRASSO_ID), "Devolviendo equipo")
  for (const column of COURT_COLUMNS) {
    await must(db.from("court_matches").update({ [column]: TOMASZEWSKI_ID }).eq(column, GRASSO_ID), "Devolviendo canchas")
  }

  for (const categoryId of new Set(participants.map((p) => p.category_id))) {
    await recalculateAndPersistCircuitRanking(categoryId)
    ok(`Ranking recalculado: categoría ${categoryId.slice(0, 8)}`)
  }
  ok("Listo.")
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
