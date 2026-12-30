/**
 * Marca como WO (is_walkover = true, status = "walkover") partidos del Circuito
 * de una lista revisada por el dueño (CSV match_id,es_wo; solo las filas con S).
 * No cambia score ni ganador, y no recalcula el ranking: en los torneos de
 * 2026 is_walkover no interviene en los puntos. Desde 2027 sí (regla de W.O. de
 * lib/circuito/calculateRankingPoints.ts): ahí se marca desde el panel, que recalcula.
 *
 * Uso:
 *   npm run mark:wo -- --file <csv> [--out <informe.md>]     → simula (clave pública, no escribe)
 *   npm run mark:wo -- --file <csv> --apply --out <rev.csv>  → escribe (clave de servicio);
 *        --out es el archivo de reversión (estado anterior) y no se pisa si ya existe.
 */

import * as dotenv from "dotenv"
dotenv.config({ path: ".env.local", quiet: true })

import { applyWithRevert, createReadClient, readAll, readText, readWhereIn, run, scriptArgs, writeReport } from "./lib/maintenance"
import { parseWalkoverList } from "../lib/players/linking/csv"
import {
  estimateRankingImpact,
  planWalkovers,
  revertCsv,
  type RankingCategory,
  type WalkoverMatch,
} from "../lib/players/linking/walkovers"

interface Participant {
  id: string
  category_id: string
  player_id: string | null
  player_2_id: string | null
  seed: number | null
  display_name: string
}

async function main() {
  const { apply, out, path } = scriptArgs(process.argv.slice(2))
  const file = path("file")
  if (!file) throw new Error("Falta --file <csv> con las columnas match_id,es_wo")
  if (apply && !out) throw new Error("Con --apply hace falta --out <archivo> para guardar la reversión")
  const list = parseWalkoverList(readText(file))
  const db = apply ? (await import("./lib/db")).createAdminClient() : createReadClient()

  const requested = list.rows.filter((r) => r.isWalkover).map((r) => r.matchId)
  const found = await readWhereIn<WalkoverMatch>(db, "circuito_matches", "id", requested)
  const plan = planWalkovers(list.rows, found)

  const categoryIds = [...new Set(plan.toMark.map((m) => m.category_id))]
  const [categories, editions, participants, matches, players] = await Promise.all([
    readWhereIn<{ id: string; name: string; draw_size: number | null; edition_id: string }>(db, "circuito_categories", "id", categoryIds),
    readAll<{ id: string; name: string; slug: string; month: number }>(db, "circuito_editions", "id, name, slug, month"),
    readWhereIn<Participant>(db, "circuito_participants", "category_id", categoryIds),
    readWhereIn<WalkoverMatch>(db, "circuito_matches", "category_id", categoryIds),
    readAll<{ id: string; display_name: string }>(db, "players", "id, display_name"),
  ])
  const editionById = new Map(editions.map((e) => [e.id, e]))
  const categoryLabel = new Map(categories.map((c) => [c.id, `${editionById.get(c.edition_id)?.name ?? "?"} · ${c.name}`]))
  const participantName = new Map(participants.map((p) => [p.id, p.display_name]))
  const playerName = new Map(players.map((p) => [p.id, p.display_name]))

  const ranking: RankingCategory[] = categories.map((c) => ({
    id: c.id,
    drawSize: c.draw_size,
    month: editionById.get(c.edition_id)?.month ?? 0,
    editionSlug: editionById.get(c.edition_id)?.slug ?? "",
    participants: participants.filter((p) => p.category_id === c.id),
    matches: matches.filter((m) => m.category_id === c.id),
  }))
  const impact = estimateRankingImpact(ranking, plan.toMark)

  const name = (id: string | null) => (id ? (participantName.get(id) ?? id) : "?")
  const report = [
    `# WO del Circuito (${apply ? "aplicado" : "simulación"})`,
    "",
    `- Se marcan: ${plan.toMark.length}`,
    `- Se saltean: ${plan.skipped.length}`,
    `- Filas con N: ${plan.notRequested}`,
    `- Filas inválidas: ${list.errors.length}`,
    `- Impacto estimado en el ranking: ${impact.length === 0 ? "ninguno" : `${impact.length} cambio(s)`}`,
    "",
    ...(list.errors.length ? ["## Filas inválidas", "", ...list.errors.map((e) => `- ${e}`), ""] : []),
    ...(plan.skipped.length ? ["## Se saltean", "", ...plan.skipped.map((s) => `- ${s.matchId}: ${s.reason}`), ""] : []),
    ...(impact.length
      ? [
          "## Impacto en el ranking",
          "",
          ...impact.map((d) => `- ${categoryLabel.get(d.categoryId)} · ${playerName.get(d.playerId) ?? d.playerId}: ${d.before} -> ${d.after}`),
          "",
        ]
      : []),
    "## Partidos a marcar",
    "",
    ...plan.toMark.map(
      (m) =>
        `- ${categoryLabel.get(m.category_id)}: ${name(m.participant_a_id)} vs ${name(m.participant_b_id)}, ${m.score}, ganó ${name(m.winner_id)} (${m.id})`,
    ),
    "",
  ].join("\n")
  console.log(report)

  if (!apply) {
    if (out) writeReport(out, report)
    return console.log("Simulación: no se escribió nada en la base. Para aplicar: --apply")
  }
  if (impact.length > 0) throw new Error("El cambio movería puntos del ranking: no se aplica.")
  if (plan.toMark.length === 0) return console.log("No hay nada para marcar.")

  const { applyWalkovers } = await import("../lib/players/linking/apply")
  const updated = await applyWithRevert(out!, plan.toMark, revertCsv, () => applyWalkovers(db, plan.toMark))
  console.log(`Partidos marcados como WO: ${updated.length} de ${plan.toMark.length}. Reversión en ${out}`)
}

run(main)
