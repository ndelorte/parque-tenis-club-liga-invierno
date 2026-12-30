import { createPublicClient } from "@/lib/supabase/public"
import { createAdminClient } from "@/lib/supabase/admin"
import { calculateRankingPoints, type CircuitoBracketMatchResult } from "@/lib/circuito/calculateRankingPoints"
import { selectDrawRule } from "@/lib/circuito/generateBracket"
import { CIRCUITO_FORMAT_SPEC } from "@/lib/circuito/formatSpec"
import { isGrandSlamMonth } from "@/lib/circuito/pointsTable"
import { isLivePointsEdition } from "@/lib/circuito/livePoints"
import { orderRankedCategories, type RankedCategory } from "@/lib/circuito/fixedCategories"
import { buildAnnualRanking, type AnnualRanking } from "@/lib/circuito/buildAnnualRanking"
import { pointsByPlayer as computePointsByPlayer } from "@/lib/circuito/pointsByPlayer"
import { fetchAllRows } from "@/lib/data/fetchAll"
import type { CircuitoParticipant } from "@/lib/circuito/types"
import type { SupabaseClient } from "@supabase/supabase-js"
import type { CircuitoParticipantRow } from "./types"

// Único escritor de circuito_ranking_points (patrón calcado de
// lib/data/standings.ts:recalculateAndPersistStandings). Reforzado por
// lib/data/__tests__/circuito-ranking-write-boundary.test.ts.
export interface CategoryRankingSnapshot {
  editionId: string
  // Puntos por jugador que da la regla aplicada a los participantes y partidos
  // de la categoría (solo los que suman: nunca hay entradas con 0).
  pointsByPlayer: Map<string, number>
}

// Calcula (sin escribir) lo que debería quedar en circuito_ranking_points para
// una categoría. null si la categoría no se puede puntuar (sin cuadro, formato
// sin regla, sin participantes).
export async function computeCircuitRankingForCategory(categoryId: string): Promise<CategoryRankingSnapshot | null> {
  const supabase = createAdminClient()

  // COR-05: un error de lectura no puede pasar por "sin datos": con los
  // partidos en null todos los puntos darían 0 y recalculateAndPersistCircuitRanking
  // borraría el ranking de la categoría. Cada lectura lanza si falla.
  const { data: category, error: categoryError } = await supabase
    .from("circuito_categories")
    .select("draw_size, edition_id")
    .eq("id", categoryId)
    .maybeSingle()
  if (categoryError) throw new Error(`Error leyendo la categoría: ${categoryError.message}`)
  if (!category?.draw_size) return null

  const rule = selectDrawRule(category.draw_size, CIRCUITO_FORMAT_SPEC)
  if (!rule) return null

  const { data: edition, error: editionError } = await supabase
    .from("circuito_editions")
    .select("month, slug")
    .eq("id", category.edition_id)
    .maybeSingle()
  if (editionError) throw new Error(`Error leyendo la edición: ${editionError.message}`)
  if (!edition) return null

  const { data: participantRows, error: participantsError } = await supabase
    .from("circuito_participants")
    .select("*")
    .eq("category_id", categoryId)
  if (participantsError) throw new Error(`Error leyendo participantes: ${participantsError.message}`)
  const participantsRaw = (participantRows ?? []) as CircuitoParticipantRow[]
  const participants: CircuitoParticipant[] = participantsRaw.map((p) => ({ id: p.id, seed: p.seed }))
  if (participants.length === 0) return null

  const { data: matchRows, error: matchesError } = await supabase
    .from("circuito_matches")
    .select("*")
    .eq("category_id", categoryId)
  if (matchesError) throw new Error(`Error leyendo partidos: ${matchesError.message}`)
  const matches: CircuitoBracketMatchResult[] = (matchRows ?? []).map((m) => ({
    bracket: m.bracket,
    round: m.round_number,
    position: m.position,
    zone: m.zone,
    participantAId: m.participant_a_id,
    participantBId: m.participant_b_id,
    winnerId: m.winner_id,
    score: m.score,
  }))

  const pointsByParticipant = calculateRankingPoints({
    format: rule.format,
    participants,
    matches,
    isGrandSlam: isGrandSlamMonth(edition.month),
    live: isLivePointsEdition(edition.slug),
  })

  // Un participante de dobles acredita los puntos a los 2 jugadores; el
  // ranking es por jugador (circuito_ranking_points.player_id), no por pareja.
  // Si una persona figura en 2 participantes, queda con el máximo.
  return { editionId: category.edition_id, pointsByPlayer: computePointsByPlayer(participantsRaw, pointsByParticipant) }
}

export async function recalculateAndPersistCircuitRanking(categoryId: string): Promise<void> {
  const supabase = createAdminClient()

  const snapshot = await computeCircuitRankingForCategory(categoryId)
  if (!snapshot) return
  const { editionId, pointsByPlayer } = snapshot

  const rows = [...pointsByPlayer.entries()].map(([playerId, points]) => ({
    playerId,
    categoryId,
    editionId,
    points,
  }))

  await upsertCircuitoRankingPoints(rows)

  // El snapshot de la categoría es exactamente lo que da el recálculo: quien
  // ya no suma (se corrigió un resultado y quedó en 0, o dejó de estar en la
  // categoría) no puede conservar una fila vieja con puntos.
  let staleQuery = supabase.from("circuito_ranking_points").delete().eq("category_id", categoryId)
  if (pointsByPlayer.size > 0) {
    staleQuery = staleQuery.not("player_id", "in", `(${[...pointsByPlayer.keys()].join(",")})`)
  }
  const { error: staleError } = await staleQuery
  if (staleError) throw new Error(`Error al limpiar el ranking del circuito: ${staleError.message}`)
}

// Borrado puntual de filas de puntos por id (correcciones de datos históricos,
// p. ej. scripts/fix-ranking-final-master-2026.ts). Devuelve cuántas borró.
export async function deleteCircuitoRankingPointsRows(rowIds: string[]): Promise<number> {
  if (rowIds.length === 0) return 0
  const supabase = createAdminClient()
  const { data, error } = await supabase.from("circuito_ranking_points").delete().in("id", rowIds).select("id")
  if (error) throw new Error(`Error al borrar puntos del circuito: ${error.message}`)
  return data?.length ?? 0
}

// Al unificar dos fichas de la misma persona (lib/players/mergePlayers.ts),
// pasa los puntos de `dropId` a `keepId`. La clave es (jugador, categoría,
// edición): si ambas fichas tienen puntos en el mismo torneo es la misma
// persona anotada dos veces, así que queda el mayor (no se suman: se contaría
// doble). Devuelve cuántas filas movió o descartó.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function mergeRankingPoints(db: SupabaseClient<any, any, any>, keepId: string, dropId: string): Promise<number> {
  type Row = { id: string; category_id: string; edition_id: string; points: number }
  const read = async (playerId: string): Promise<Row[]> => {
    const { data, error } = await db
      .from("circuito_ranking_points")
      .select("id, category_id, edition_id, points")
      .eq("player_id", playerId)
    if (error) throw new Error(`Leyendo puntos: ${error.message}`)
    return (data ?? []) as Row[]
  }
  const [dropRows, keepRows] = [await read(dropId), await read(keepId)]

  for (const row of dropRows) {
    const existing = keepRows.find((k) => k.category_id === row.category_id && k.edition_id === row.edition_id)
    if (existing) {
      if (row.points > existing.points) {
        const { error } = await db.from("circuito_ranking_points").update({ points: row.points }).eq("id", existing.id)
        if (error) throw new Error(`Actualizando puntos: ${error.message}`)
      }
      const { error } = await db.from("circuito_ranking_points").delete().eq("id", row.id)
      if (error) throw new Error(`Quitando puntos duplicados: ${error.message}`)
    } else {
      const { error } = await db.from("circuito_ranking_points").update({ player_id: keepId }).eq("id", row.id)
      if (error) throw new Error(`Moviendo puntos: ${error.message}`)
    }
  }
  return dropRows.length
}

export interface CircuitoRankingPointsInput {
  playerId: string
  categoryId: string
  editionId: string
  points: number
}

// Único punto de escritura real de circuito_ranking_points — tanto el
// recálculo en vivo (arriba) como el import histórico de Challonge
// (scripts/import-challonge.ts, Sprint C7) pasan por acá, así el invariante
// que reforzamos con circuito-ranking-write-boundary.test.ts sigue siendo
// cierto aunque el import calcule los puntos de otra forma (desde
// final_rank de Challonge en vez de circuito_matches).
export async function upsertCircuitoRankingPoints(rows: CircuitoRankingPointsInput[]): Promise<void> {
  if (rows.length === 0) return
  const supabase = createAdminClient()

  const payload = rows.map((r) => ({
    player_id: r.playerId,
    category_id: r.categoryId,
    edition_id: r.editionId,
    points: r.points,
    computed_at: new Date().toISOString(),
  }))

  const { error } = await supabase
    .from("circuito_ranking_points")
    .upsert(payload, { onConflict: "player_id,category_id,edition_id" })
  if (error) throw new Error(`Error al actualizar el ranking del circuito: ${error.message}`)
}

export interface CircuitoRankingEntry {
  playerId: string
  playerName: string
  points: number
}

export async function getCircuitRanking(editionId: string, categoryId?: string): Promise<CircuitoRankingEntry[]> {
  const supabase = createPublicClient()
  const { data, error } = await fetchAllRows((from, to) => {
    let query = supabase
      .from("circuito_ranking_points")
      .select("player_id, points, players(display_name)")
      .eq("edition_id", editionId)
    if (categoryId) query = query.eq("category_id", categoryId)
    return query.order("id").range(from, to)
  })
  if (error || !data) return []

  const totals = new Map<string, { name: string; points: number }>()
  for (const row of data as unknown as Array<{ player_id: string; points: number; players: { display_name: string } | null }>) {
    const current = totals.get(row.player_id)
    const name = row.players?.display_name ?? "—"
    totals.set(row.player_id, { name, points: (current?.points ?? 0) + row.points })
  }

  return [...totals.entries()]
    .map(([playerId, v]) => ({ playerId, playerName: v.name, points: v.points }))
    .sort((a, b) => b.points - a.points)
}

// Ranking anual de UNA categoría: reglas-circuito-del-parque.md — "el
// ranking anual suma los puntos de TODOS los torneos jugados en el año" (no
// hay esquema de "mejores N", no hay mínimo de torneos). categorySlug es
// obligatorio a propósito: sumar puntos entre categorías distintas no tiene
// sentido competitivo (no existe un ranking "general" cruzando categorías).
// Filtra por slug porque cada edición mensual crea sus propias filas de
// circuito_categories (incluso con el mismo slug) — no hay una categoría
// "canónica" única. El orden y el desempate (OQ-38) los resuelve
// lib/circuito/buildAnnualRanking.ts.
// `beforeMonth`: solo cuenta los torneos de meses anteriores (el ranking
// "hasta ese momento", para sortear el cuadro de un torneo sin que cuenten ni
// ese torneo ni los que vienen después).
// `options.throwOnError`: ante un error de lectura lanza en vez de devolver un
// ranking vacío (el sorteo del Final Master no puede asumir "sin ranking").
// Por defecto se mantiene el contrato público: vacío ante error.
export async function getAnnualCircuitRanking(
  year: number,
  categorySlug: string,
  beforeMonth?: number,
  options?: { throwOnError?: boolean },
): Promise<AnnualRanking> {
  const supabase = createPublicClient()
  const { data, error } = await fetchAllRows((from, to) => {
    const query = supabase
      .from("circuito_ranking_points")
      .select(
        "player_id, edition_id, points, players(display_name), circuito_categories!inner(slug), circuito_editions!inner(year, month, name)",
      )
      .eq("circuito_editions.year", year)
      .eq("circuito_categories.slug", categorySlug)
      .gt("points", 0)
    return (beforeMonth === undefined ? query : query.lt("circuito_editions.month", beforeMonth)).order("id").range(from, to)
  })

  if (error || !data) {
    if (options?.throwOnError) throw new Error(`No se pudo leer el ranking anual: ${error?.message ?? "sin datos"}`)
    return { entries: [], tournaments: [] }
  }

  type Row = {
    player_id: string
    edition_id: string
    points: number
    players: { display_name: string } | null
    circuito_editions: { month: number; name: string } | null
  }
  return buildAnnualRanking(
    (data as unknown as Row[]).map((r) => ({
      playerId: r.player_id,
      playerName: r.players?.display_name ?? "—",
      editionId: r.edition_id,
      editionName: r.circuito_editions?.name ?? "—",
      month: r.circuito_editions?.month ?? 0,
      points: r.points,
    })),
  )
}

// Categorías (fijas o agregadas a mano) con al menos un jugador con puntos en
// el ranking del año — las demás no se muestran en /ranking ni en
// /final-master. Trae las filas del año paginadas (PostgREST corta cada
// respuesta en 1000 y a medida que avanza el año las filas lo superan).
export async function getCircuitoCategoriesWithRanking(year: number): Promise<RankedCategory[]> {
  const supabase = createPublicClient()
  const { data, error } = await fetchAllRows((from, to) =>
    supabase
      .from("circuito_ranking_points")
      .select("circuito_categories!inner(name, slug, type), circuito_editions!inner(year)")
      .eq("circuito_editions.year", year)
      .gt("points", 0)
      .order("id")
      .range(from, to),
  )
  if (error || !data) return []

  const found = new Map<string, RankedCategory>()
  for (const row of data as unknown as Array<{ circuito_categories: RankedCategory }>) {
    const c = row.circuito_categories
    found.set(c.slug, { name: c.name, slug: c.slug, type: c.type })
  }
  return orderRankedCategories([...found.values()], year)
}
