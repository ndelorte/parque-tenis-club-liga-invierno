/**
 * Completa interparque_players.player_id (migración 024) cuando está nulo,
 * emparejando por nombre contra las fichas activas de `players`. No crea fichas.
 *
 * Uso:
 *   npm run link:interparque -- [--out <informe.md>]             → simula (clave pública, no escribe)
 *   npm run link:interparque -- --decisions <csv>                → suma decisiones manuales
 *                                  (columnas interparque_player_id,player_id)
 *   npm run link:interparque -- --apply [--decisions <csv>]      → escribe (clave de servicio)
 */

import * as dotenv from "dotenv"
dotenv.config({ path: ".env.local", quiet: true })

import { createReadClient, hasColumn, readActivePlayers, readAll, readText, run, scriptArgs, writeReport } from "./lib/maintenance"
import { parseInterparqueDecisions } from "../lib/players/linking/csv"
import { planInterparqueLinks } from "../lib/players/linking/plan"
import { linkReport } from "../lib/players/linking/report"

interface Row {
  id: string
  edition_id: string
  first_name: string
  last_name: string
  player_id?: string | null
}

async function main() {
  const { apply, out, path } = scriptArgs(process.argv.slice(2))
  const decisionsPath = path("decisions")
  const decisions = decisionsPath ? parseInterparqueDecisions(readText(decisionsPath)) : { rows: [], errors: [] }
  const db = apply ? (await import("./lib/db")).createAdminClient() : createReadClient()

  const notes = decisions.errors.map((e) => `Decisiones: ${e}`)
  const linkable = await hasColumn(db, "interparque_players", "player_id")
  if (!linkable) {
    const message = "Falta correr la migración 024: interparque_players.player_id todavía no existe."
    if (apply) throw new Error(message)
    notes.push(`${message} Se muestran las sugerencias; no se puede aplicar.`)
  }

  const columns = "id, edition_id, first_name, last_name"
  const [rows, editions, players] = await Promise.all([
    readAll<Row>(db, "interparque_players", linkable ? `${columns}, player_id` : columns),
    readAll<{ id: string; number: number }>(db, "interparque_editions", "id, number"),
    readActivePlayers(db),
  ])
  const editionNumber = new Map(editions.map((e) => [e.id, e.number]))

  const plan = planInterparqueLinks({
    rows: rows.map((r) => ({
      id: r.id,
      edition_id: r.edition_id,
      name: `${r.first_name} ${r.last_name}`.trim(),
      label: `Edición ${editionNumber.get(r.edition_id) ?? "?"}`,
      player_id: r.player_id ?? null,
    })),
    players,
    decisions: decisions.rows,
  })

  const report = linkReport(
    `Vínculos de Interparque (${apply ? "aplicado" : "simulación"})`,
    plan,
    [
      ["review", "A revisar (nombre parecido)"],
      ["multiple", "Varias coincidencias"],
      ["none", "Sin ficha en el club"],
      ["conflict", "Ficha repetida en la edición"],
      ["decision", "Decisiones no aplicadas"],
    ],
    notes,
  )
  console.log(report)
  if (out) writeReport(out, report)

  if (!apply) return console.log("Simulación: no se escribió nada en la base. Para aplicar: --apply")
  const { applyLinkChanges } = await import("../lib/players/linking/apply")
  console.log(`Vínculos escritos: ${await applyLinkChanges(db, "interparque_players", plan.changes)}`)
}

run(main)
