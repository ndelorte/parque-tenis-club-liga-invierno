import {
  choicesFromSeeds,
  nobodyRanked,
  positionsBeforeDraw,
  resolveSeeding,
  SeedTieError,
  type DrawEntrant,
  type DrawRanking,
  type SeedChoice,
} from "@/lib/circuito/drawSeeding"
import { CIRCUITO_FORMAT_SPEC } from "@/lib/circuito/formatSpec"
import { selectDrawRule } from "@/lib/circuito/generateBracket"
import { rankingCategorySlug } from "@/lib/circuito/ranking12Months"
import { usesRules2027 } from "@/lib/circuito/season"
import { getArgentinaMonth, getArgentinaYear } from "@/lib/dates/argentina"
import { isMissingTableError } from "@/lib/playoffs/migration022"
import { createAdminClient } from "@/lib/supabase/admin"
import { getCategoryTournaments } from "./ranking12Months"
import type { CircuitoCategoryRow, CircuitoEditionRow, CircuitoParticipantRow } from "./types"

type AdminClient = ReturnType<typeof createAdminClient>
type Participant = Pick<CircuitoParticipantRow, "id" | "player_id" | "player_2_id" | "display_name" | "seed">

// Un error al leer frena el sorteo: nunca se toma como "sin ranking" (S1).
const NOT_READ = "No se pudo leer el Ranking, así que no se sorteó ni se cambió nada. Probá de nuevo."

const toEntrant = (p: Participant): DrawEntrant => ({
  playerId: p.player_id,
  player2Id: p.player_2_id,
  name: p.display_name,
})

async function currentPositions(
  category: Pick<CircuitoCategoryRow, "slug">,
  edition: Pick<CircuitoEditionRow, "id" | "year">,
): Promise<DrawRanking["positions"]> {
  const now = new Date()
  const today = { year: getArgentinaYear(now), month: getArgentinaMonth(now) }
  const tournaments = await getCategoryTournaments(rankingCategorySlug(category.slug, edition.year), today)
  return positionsBeforeDraw(tournaments, edition.id, today)
}

// Con qué Ranking se sorteó la categoría. null: se sorteó sin la migración 032.
async function readDrawRanking(supabase: AdminClient, categoryId: string): Promise<DrawRanking | null> {
  const { data, error } = await supabase
    .from("circuito_draw_rankings")
    .select("positions, choices")
    .eq("category_id", categoryId)
    .maybeSingle()
  if (isMissingTableError(error)) return null
  if (error) throw new Error(NOT_READ)
  return data
}

/**
 * Prepara los preclasificados de un sorteo desde 2027, con los inscriptos como van a
 * quedar: los de ahora, más `adding`, menos `removingId`. Devuelve el puesto de cada
 * uno por la ficha de su primer jugador; null si no hay que usarlo (torneos de 2026, o
 * quedan menos inscriptos que los necesarios para sortear).
 *
 * Se llama ANTES de cambiar inscriptos o cuadro: si hay un empate sin resolver
 * (SeedTieError) o no se puede leer el Ranking, lanza y la categoría queda como estaba.
 */
export async function prepareDrawSeeding(
  supabase: AdminClient,
  categoryId: string,
  {
    redraw,
    adding,
    removingId,
    choices = [],
  }: {
    redraw: boolean // ya hay cuadro: se usan el Ranking y las elecciones con los que se sorteó
    adding?: DrawEntrant
    removingId?: string
    choices?: SeedChoice[]
  },
): Promise<ReadonlyMap<string, number> | null> {
  const { data: category, error } = await supabase
    .from("circuito_categories")
    .select("slug, circuito_editions!inner(id, year)")
    .eq("id", categoryId)
    .maybeSingle()
  if (error || !category) throw new Error("No se encontró la categoría.")
  const edition = (category as unknown as { circuito_editions: Pick<CircuitoEditionRow, "id" | "year"> }).circuito_editions
  if (!usesRules2027(edition.year)) return null

  const { data: rows, error: participantsError } = await supabase
    .from("circuito_participants")
    .select("id, player_id, player_2_id, display_name, seed")
    .eq("category_id", categoryId)
  if (participantsError) throw new Error(`Error al leer participantes: ${participantsError.message}`)
  const participants = (rows ?? []) as Participant[]
  const entrants = [...participants.filter((p) => p.id !== removingId).map(toEntrant), ...(adding ? [adding] : [])]

  // Queda sin cuadro: el próximo sorteo es uno nuevo, con el Ranking de ese día.
  if (!selectDrawRule(entrants.length, CIRCUITO_FORMAT_SPEC)) return null

  const previous = redraw ? await readDrawRanking(supabase, categoryId) : null
  const previousSeeds = redraw ? participants.map((p) => ({ playerId: p.player_id, seed: p.seed })) : []
  const ranking: DrawRanking = {
    positions:
      previous?.positions ??
      (await currentPositions(category, edition).catch((e: unknown) => {
        console.error("[circuito] no se pudo leer el Ranking para sortear", e)
        throw new Error(NOT_READ)
      })),
    choices: [...(previous?.choices ?? choicesFromSeeds(previousSeeds)), ...choices],
  }
  const { seeds, ties } = resolveSeeding(entrants, ranking, CIRCUITO_FORMAT_SPEC.seededCount)
  if (ties.length > 0) throw new SeedTieError(ties)

  const { error: saveError } = await supabase
    .from("circuito_draw_rankings")
    .upsert({ category_id: categoryId, ...ranking, updated_at: new Date().toISOString() }, { onConflict: "category_id" })
  if (saveError && !isMissingTableError(saveError)) throw new Error("No se pudo guardar el orden del sorteo: no se cambió nada. Probá de nuevo.")

  return new Map(seeds.map((id, i) => [id, i + 1]))
}

/** Para el panel: si falta la migración 032 y si nadie de la categoría tiene puntos. Solo lee. */
export async function getDrawSeedingStatus(
  category: Pick<CircuitoCategoryRow, "slug" | "draw_size">,
  edition: Pick<CircuitoEditionRow, "id" | "year">,
  participants: readonly Participant[],
): Promise<{ migrationMissing: boolean; canPickSeeds: boolean }> {
  const [{ error }, positions] = await Promise.all([
    createAdminClient().from("circuito_draw_rankings").select("category_id").limit(1),
    category.draw_size === null ? currentPositions(category, edition) : null,
  ])
  return {
    migrationMissing: isMissingTableError(error),
    canPickSeeds: positions !== null && nobodyRanked(participants.map(toEntrant), positions),
  }
}
