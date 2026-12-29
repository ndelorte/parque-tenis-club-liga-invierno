/**
 * Marca como WO (is_walkover = true) partidos de Mid Master y Final Master de
 * una lista revisada por el dueño (CSV match_id,es_wo; solo las filas con S).
 * No cambia score, ganador ni status: posiciones y clasificados quedan igual.
 *
 * Uso:
 *   npm run mark:wo-master -- --file <csv> [--out <informe.md>]     → simula (clave pública, no escribe)
 *   npm run mark:wo-master -- --file <csv> --apply --out <rev.csv>  → escribe (clave de servicio,
 *        requiere la migración 025); --out es el archivo de reversión y no se pisa si ya existe.
 */

import * as dotenv from "dotenv"
dotenv.config({ path: ".env.local", quiet: true })

import { applyWithRevert, createReadClient, hasColumn, readText, readWhereIn, run, scriptArgs, writeReport } from "./lib/maintenance"
import { parseWalkoverList } from "../lib/players/linking/csv"
import { compareMasterStandings, masterRevertCsv, planMasterWalkovers } from "../lib/players/linking/masterWalkovers"
import { MIGRATION_025_MESSAGE } from "../lib/mid-master/migration025"
import type { DbMmCategory, DbMmEdition, DbMmGroup, DbMmMatch, DbMmParticipant } from "../lib/data/mid-master/types"

async function main() {
  const { apply, out, path } = scriptArgs(process.argv.slice(2))
  const file = path("file")
  if (!file) throw new Error("Falta --file <csv> con las columnas match_id,es_wo")
  if (apply && !out) throw new Error("Con --apply hace falta --out <archivo> para guardar la reversión")
  const list = parseWalkoverList(readText(file))
  const db = apply ? (await import("./lib/db")).createAdminClient() : createReadClient()
  const migrated = await hasColumn(db, "mid_master_matches", "is_walkover")
  if (apply && !migrated) throw new Error(MIGRATION_025_MESSAGE)

  const found = await readWhereIn<DbMmMatch>(db, "mid_master_matches", "id", list.rows.map((r) => r.matchId))
  const plan = planMasterWalkovers(list.rows, found)

  const categoryIds = [...new Set(found.map((m) => m.category_id))]
  const [categories, groups, participants, matches] = await Promise.all([
    readWhereIn<DbMmCategory>(db, "mid_master_categories", "id", categoryIds),
    readWhereIn<DbMmGroup>(db, "mid_master_groups", "category_id", categoryIds),
    readWhereIn<DbMmParticipant>(db, "mid_master_participants", "category_id", categoryIds),
    readWhereIn<DbMmMatch>(db, "mid_master_matches", "category_id", categoryIds),
  ])
  const editions = await readWhereIn<DbMmEdition>(db, "mid_master_editions", "id", categories.map((c) => c.edition_id))
  const changed = compareMasterStandings(groups, participants, matches, plan.toMark)

  const editionById = new Map(editions.map((e) => [e.id, e]))
  const categoryLabel = new Map(
    categories.map((c) => {
      const edition = editionById.get(c.edition_id)
      return [c.id, `${edition?.name ?? "?"} ${edition?.year ?? ""} · ${c.name}`]
    }),
  )
  const name = new Map(participants.map((p) => [p.id, p.name]))
  const matchById = new Map(found.map((m) => [m.id, m]))
  const describe = (id: string) => {
    const m = matchById.get(id)
    if (!m) return id
    const who = (p: string | null) => (p ? (name.get(p) ?? p) : "?")
    return `${categoryLabel.get(m.category_id)} (${m.phase}): ${who(m.participant_1_id)} vs ${who(m.participant_2_id)}, ${m.score}, ganó ${who(m.winner_participant_id)} (${id})`
  }

  const requested = plan.checks.filter((c) => c.requested)
  const report = [
    `# WO de Mid Master y Final Master (${apply ? "aplicado" : "simulación"})`,
    "",
    ...(migrated
      ? []
      : ["**Falta correr la migración 025** (supabase/migrations/025_master_walkover.sql): todavía no se puede aplicar.", ""]),
    `- Filas con S: ${requested.length}`,
    `- Se marcan${migrated ? "" : " (cuando esté la migración)"}: ${plan.toMark.length}`,
    `- Se saltean: ${requested.length - plan.toMark.length}`,
    `- Filas con N: ${plan.checks.length - requested.length}`,
    `- Filas inválidas: ${list.errors.length}`,
    `- Posiciones y clasificados: ${
      changed.length === 0
        ? `sin cambios (${groups.length} zonas comparadas antes y después; el cuadro final no se escribe)`
        : `CAMBIAN en ${changed.length} zona(s): ${changed.join(", ")}`
    }`,
    "",
    ...(list.errors.length ? ["## Filas inválidas", "", ...list.errors.map((e) => `- ${e}`), ""] : []),
    "## Validación por fila",
    "",
    ...plan.checks.map((c) => `- ${c.requested ? "S" : "N"} · ${c.problem ?? "ok"} · ${describe(c.matchId)}`),
    "",
  ].join("\n")
  console.log(report)

  if (!apply) {
    if (out) writeReport(out, report)
    return console.log("Simulación: no se escribió nada en la base. Para aplicar: --apply")
  }
  if (changed.length > 0) throw new Error("El cambio movería posiciones: no se aplica.")
  if (plan.toMark.length === 0) return console.log("No hay nada para marcar.")

  const { applyWalkovers, MASTER_WALKOVER } = await import("../lib/players/linking/apply")
  const updated = await applyWithRevert(out!, plan.toMark, masterRevertCsv, () =>
    applyWalkovers(db, plan.toMark, MASTER_WALKOVER),
  )
  console.log(`Partidos marcados como WO: ${updated.length} de ${plan.toMark.length}. Reversión en ${out}`)
}

run(main)
