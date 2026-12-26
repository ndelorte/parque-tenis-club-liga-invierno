/**
 * Completa mid_master_participants.player_id / player_2_id cuando están nulos,
 * emparejando por nombre contra las fichas activas de `players`.
 *
 * Uso:
 *   npm run link:mid-master -- [--out <informe.md>]              → simula (clave pública, no escribe)
 *   npm run link:mid-master -- --decisions <csv>                 → suma decisiones manuales
 *                                  (columnas participant_id,player_id,player_2_id)
 *   npm run link:mid-master -- --apply [--decisions <csv>]       → escribe (clave de servicio)
 */

import * as dotenv from "dotenv"
dotenv.config({ path: ".env.local", quiet: true })

import { createReadClient, hasColumn, readActivePlayers, readAll, readText, run, scriptArgs, writeReport } from "./lib/maintenance"
import { parseMidMasterDecisions } from "../lib/players/linking/csv"
import { planMidMasterLinks, type MidMasterRow } from "../lib/players/linking/plan"
import { linkReport } from "../lib/players/linking/report"

async function main() {
  const { apply, out, path } = scriptArgs(process.argv.slice(2))
  const decisionsPath = path("decisions")
  const decisions = decisionsPath ? parseMidMasterDecisions(readText(decisionsPath)) : { rows: [], errors: [] }
  const db = apply ? (await import("./lib/db")).createAdminClient() : createReadClient()

  const notes = decisions.errors.map((e) => `Decisiones: ${e}`)
  const linkable =
    (await hasColumn(db, "mid_master_participants", "player_id")) &&
    (await hasColumn(db, "mid_master_participants", "player_2_id"))
  if (!linkable) {
    const message = "Falta la migración 018: mid_master_participants no tiene player_id / player_2_id."
    if (apply) throw new Error(message)
    notes.push(`${message} Se muestran sugerencias; no se puede aplicar.`)
  }

  const [rows, categories, editions, players] = await Promise.all([
    readAll<MidMasterRow>(db, "mid_master_participants", linkable ? "id, category_id, name, player_id, player_2_id" : "id, category_id, name"),
    readAll<{ id: string; name: string; type: string; edition_id: string }>(db, "mid_master_categories", "id, name, type, edition_id"),
    readAll<{ id: string; name: string; year: number }>(db, "mid_master_editions", "id, name, year"),
    readActivePlayers(db),
  ])
  const editionLabel = new Map(editions.map((e) => [e.id, `${e.name} ${e.year}`]))

  const plan = planMidMasterLinks({
    participants: rows.map((r) => ({ ...r, player_id: r.player_id ?? null, player_2_id: r.player_2_id ?? null })),
    categories: categories.map((c) => ({ id: c.id, type: c.type, label: `${editionLabel.get(c.edition_id) ?? "?"} · ${c.name}` })),
    players,
    decisions: decisions.rows,
  })

  const report = linkReport(
    `Vínculos del Mid Master (${apply ? "aplicado" : "simulación"})`,
    plan,
    [
      ["review", "A revisar (nombre parecido)"],
      ["multiple", "Varias coincidencias"],
      ["none", "Sin coincidencia"],
      ["conflict", "Quedarían repetidos en la categoría"],
      ["format", "Nombres con formato no interpretable"],
      ["decision", "Decisiones no aplicadas"],
    ],
    notes,
  )
  console.log(report)
  if (out) writeReport(out, report)

  if (!apply) return console.log("Simulación: no se escribió nada en la base. Para aplicar: --apply")
  const { applyLinkChanges } = await import("../lib/players/linking/apply")
  console.log(`Vínculos escritos: ${await applyLinkChanges(db, "mid_master_participants", plan.changes)}`)
}

run(main)
