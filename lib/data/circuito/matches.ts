import { createPublicClient } from "@/lib/supabase/public"
import { createAdminClient } from "@/lib/supabase/admin"
import { calculateCircuitoMatchResult } from "@/lib/circuito/calculateCircuitoMatchResult"
import { CIRCUITO_FORMAT_SPEC } from "@/lib/circuito/formatSpec"
import { selectDrawRule } from "@/lib/circuito/generateBracket"
import type { CircuitoParticipant, DrawFormatKind } from "@/lib/circuito/types"
import { canReorderBracket, computeSwapUpdates } from "@/lib/circuito/swapParticipants"
import { HISTORICAL_REPECHAJE_NOTE } from "@/lib/circuito/repechajeSync"
import { isPanelGeneratedBracket } from "@/lib/circuito/syncBracketSlots"
import { toConfirmIds, walkoverScoreFor, winnerSideOverToConfirm } from "@/lib/circuito/toConfirm"
import { ensureRepechajeStructure, syncCircuitoBracketSlots, toBracketSlotMatch } from "./bracket"
import { recalculateAndPersistCircuitRanking } from "./ranking"
import type { CircuitoMatchRow } from "./types"

type AdminClient = ReturnType<typeof createAdminClient>

export async function getCircuitoMatches(categoryId: string): Promise<CircuitoMatchRow[]> {
  const supabase = createPublicClient()
  const { data, error } = await supabase
    .from("circuito_matches")
    .select("*")
    .eq("category_id", categoryId)
    .order("round_number")
    .order("position")

  if (error || !data) return []
  return data
}

async function getTotalRounds(supabase: AdminClient, categoryId: string, bracket: "main" | "repechaje") {
  const { data } = await supabase
    .from("circuito_matches")
    .select("round_number")
    .eq("category_id", categoryId)
    .eq("bracket", bracket)
    .order("round_number", { ascending: false })
    .limit(1)
  return data?.[0]?.round_number ?? 0
}

// La final de cada categoría juega el 3er set con score real (excepción de
// reglas-circuito-del-parque.md); el repechaje nunca cuenta como "la final".
function isFinalRound(format: DrawFormatKind, bracket: "main" | "repechaje", roundNumber: number, totalRounds: number) {
  if (bracket === "repechaje") return false
  switch (format) {
    case "round_robin_pure":
      return false
    case "round_robin_with_final":
      return roundNumber === 2
    case "groups_then_knockout":
      return roundNumber === 3
    case "single_elimination":
      return roundNumber === totalRounds
  }
}

export async function submitCircuitoMatchResult(
  matchId: string,
  score: string,
  isWalkover: boolean,
): Promise<void> {
  await saveCircuitoMatchResult(matchId, () => ({ score, isWalkover }))
}

// El rival de un inscripto "A confirmar" que al final no se pudo confirmar:
// se le da el partido por ganado (walkover) y avanza. El lugar "A confirmar"
// no tiene jugador: no suma puntos ni entra al repechaje.
export async function giveWinOverToConfirm(matchId: string): Promise<void> {
  await saveCircuitoMatchResult(matchId, (winnerSide) => {
    if (!winnerSide) throw new Error("Este partido no tiene un rival «A confirmar» (o los dos lo son).")
    return { score: walkoverScoreFor(winnerSide), isWalkover: true }
  })
}

// `resolve` recibe el lado que gana si el partido es contra un "A confirmar"
// (null si es un partido común) y devuelve el resultado a guardar.
async function saveCircuitoMatchResult(
  matchId: string,
  resolve: (winnerSideOverToConfirm: "A" | "B" | null) => { score: string; isWalkover: boolean },
): Promise<void> {
  const supabase = createAdminClient()

  const { data: match, error: matchError } = await supabase
    .from("circuito_matches")
    .select("*")
    .eq("id", matchId)
    .maybeSingle()
  if (matchError || !match) throw new Error("Partido no encontrado.")
  if (!match.participant_a_id || !match.participant_b_id) {
    throw new Error("El partido todavía no tiene los dos participantes definidos.")
  }

  const { data: category, error: categoryError } = await supabase
    .from("circuito_categories")
    .select("draw_size")
    .eq("id", match.category_id)
    .maybeSingle()
  if (categoryError || !category?.draw_size) throw new Error("La categoría no tiene un cuadro generado.")

  const rule = selectDrawRule(category.draw_size, CIRCUITO_FORMAT_SPEC)
  if (!rule) throw new Error("No hay un formato válido para esta categoría.")

  await assertPanelGeneratedBracket(supabase, match.category_id)

  const { data: participantRows, error: participantsError } = await supabase
    .from("circuito_participants")
    .select("id, player_id, player_2_id, display_name")
    .in("id", [match.participant_a_id, match.participant_b_id])
  if (participantsError) throw new Error("Error al leer los participantes del partido.")
  const pending = toConfirmIds(participantRows ?? [])
  if (pending.size === 2) throw new Error("Los dos lugares de este partido están «A confirmar»: confirmá al menos a uno.")
  const pendingWinnerSide = winnerSideOverToConfirm(
    { participantAId: match.participant_a_id, participantBId: match.participant_b_id },
    pending,
  )
  const { score, isWalkover } = resolve(pendingWinnerSide)
  // Contra un "A confirmar" no se juega: o se confirma quién es, o se le da el
  // partido por ganado al rival. Un resultado común lo contaría como jugador.
  if (pendingWinnerSide && (!isWalkover || score !== walkoverScoreFor(pendingWinnerSide))) {
    throw new Error("Uno de los dos está «A confirmar»: confirmá quién es antes de cargar el resultado, o dale el partido por ganado al rival.")
  }

  const totalRounds = await getTotalRounds(supabase, match.category_id, match.bracket)
  const isFinal = isFinalRound(rule.format, match.bracket, match.round_number, totalRounds)

  const result = calculateCircuitoMatchResult(score, isFinal, isWalkover)
  const winnerId = result.winnerSide === "A" ? match.participant_a_id : match.participant_b_id

  const { error: updateError } = await supabase
    .from("circuito_matches")
    .update({
      score,
      winner_id: winnerId,
      is_walkover: isWalkover,
      status: isWalkover ? "walkover" : "played",
    })
    .eq("id", matchId)
  if (updateError) throw new Error(`Error al guardar el resultado: ${updateError.message}`)

  // Todo lo que depende de este resultado se recalcula desde cero (no se
  // "avanza" solo este ganador): si se corrigió un resultado ya cargado, el
  // cambio se propaga en cascada — ver lib/circuito/syncBracketSlots.ts.
  if (rule.format === "single_elimination") await ensureRepechajeStructure(supabase, match.category_id)
  await syncCircuitoBracketSlots(supabase, match.category_id, rule.format)

  // El resultado ya quedó guardado: si falla el ranking hay que decirlo así,
  // para que el organizador no crea que se perdió la carga.
  try {
    await recalculateAndPersistCircuitRanking(match.category_id)
  } catch (e) {
    console.error("[circuito] falló el recálculo del ranking tras guardar un resultado", e)
    throw new Error("El resultado quedó guardado, pero falló el recálculo del ranking. Volvé a guardarlo para reintentar.")
  }
}

// Intercambia de lugar a dos participantes del cuadro recién generado (el
// organizador corrige a mano lo que armó el sorteo). Solo antes de que se
// cargue cualquier resultado.
export async function swapCircuitoParticipants(
  categoryId: string,
  participantAId: string,
  participantBId: string,
  bracket: "main" | "repechaje" = "main",
): Promise<void> {
  const supabase = createAdminClient()

  const { data: category, error: categoryError } = await supabase
    .from("circuito_categories")
    .select("draw_size")
    .eq("id", categoryId)
    .maybeSingle()
  if (categoryError || !category?.draw_size) throw new Error("La categoría no tiene un cuadro generado.")
  const rule = selectDrawRule(category.draw_size, CIRCUITO_FORMAT_SPEC)
  if (!rule) throw new Error("No hay un formato válido para esta categoría.")

  await assertPanelGeneratedBracket(supabase, categoryId)

  const { data: matchRows, error } = await supabase.from("circuito_matches").select("*").eq("category_id", categoryId)
  if (error) throw new Error(`Error al leer el cuadro: ${error.message}`)
  const rows = (matchRows ?? []) as CircuitoMatchRow[]
  const slotMatches = rows.map(toBracketSlotMatch)

  if (!canReorderBracket(slotMatches.filter((m) => m.bracket === bracket))) {
    throw new Error(
      bracket === "main"
        ? "Ya hay resultados cargados: el orden del cuadro no se puede cambiar."
        : "Ya hay resultados cargados en el repechaje: su orden no se puede cambiar.",
    )
  }

  const updates = computeSwapUpdates(slotMatches, participantAId, participantBId, bracket)
  const applied: typeof updates = []
  try {
    for (const u of updates) {
      const { error: updateError } = await supabase
        .from("circuito_matches")
        .update({ participant_a_id: u.participantAId, participant_b_id: u.participantBId })
        .eq("id", u.matchId)
      if (updateError) throw new Error(`Error al mover participantes: ${updateError.message}`)
      applied.push(u)
    }
    await syncCircuitoBracketSlots(supabase, categoryId, rule.format)
  } catch (e) {
    // Sin transacciones: se vuelve atrás lo ya escrito para no dejar un
    // participante repetido en el cuadro.
    for (const u of applied) {
      const original = rows.find((r) => r.id === u.matchId)
      if (original) {
        await supabase
          .from("circuito_matches")
          .update({ participant_a_id: original.participant_a_id, participant_b_id: original.participant_b_id })
          .eq("id", u.matchId)
      }
    }
    throw e
  }
}

// Pone al día el repechaje de un cuadro de eliminación armado por el panel
// (forma fija + lugares según los resultados ya cargados). Nunca toca los
// cuadros importados de Challonge ni los de otro formato. Es idempotente (solo
// escribe si algo cambia), pero escribe: se llama desde las acciones del panel,
// nunca al renderizar una página
// (lib/data/__tests__/circuito-render-write-boundary.test.ts).
// `failed` distingue un error real de un import histórico (que no se recalcula).
export async function refreshRepechajeStructure(
  categoryId: string,
): Promise<{ ok: boolean; failed: boolean; message: string | null }> {
  try {
    const supabase = createAdminClient()
    const { data: category } = await supabase.from("circuito_categories").select("draw_size").eq("id", categoryId).maybeSingle()
    if (!category?.draw_size) return { ok: true, failed: false, message: null }
    const rule = selectDrawRule(category.draw_size, CIRCUITO_FORMAT_SPEC)
    if (rule?.format !== "single_elimination") return { ok: true, failed: false, message: null }

    // import histórico: no se recalcula nada
    if (!(await isPanelBracket(supabase, categoryId))) return { ok: false, failed: false, message: HISTORICAL_REPECHAJE_NOTE }
    await ensureRepechajeStructure(supabase, categoryId)
    // Siempre se recalculan los lugares: aunque la forma sea la misma, el
    // acomodo puede haber quedado de una versión anterior (idempotente: solo
    // escribe si algo cambia).
    await syncCircuitoBracketSlots(supabase, categoryId, rule.format)
    return { ok: true, failed: false, message: null }
  } catch (e) {
    console.error("[circuito] no se pudo actualizar el repechaje", e)
    return { ok: false, failed: true, message: `No se pudo actualizar el repechaje: ${e instanceof Error ? e.message : String(e)}` }
  }
}

// Vuelve a armar el repechaje desde cero (borra sus partidos y resultados: no
// da puntos) con los que perdieron su primer partido. Para repechajes que
// quedaron con el armado viejo y ya tienen resultados, que «Actualizar» no
// rehace. Solo cuadros de eliminación armados por el panel.
export async function rebuildCircuitoRepechaje(categoryId: string): Promise<void> {
  const supabase = createAdminClient()
  const { data: category } = await supabase.from("circuito_categories").select("draw_size").eq("id", categoryId).maybeSingle()
  const rule = category?.draw_size ? selectDrawRule(category.draw_size, CIRCUITO_FORMAT_SPEC) : null
  if (rule?.format !== "single_elimination") throw new Error("Esta categoría no tiene repechaje.")
  await assertPanelGeneratedBracket(supabase, categoryId)

  const { error } = await supabase.from("circuito_matches").delete().eq("category_id", categoryId).eq("bracket", "repechaje")
  if (error) throw new Error(`Error al borrar el repechaje: ${error.message}`)
  await ensureRepechajeStructure(supabase, categoryId)
  await syncCircuitoBracketSlots(supabase, categoryId, rule.format)
}

// Los cuadros importados de Challonge no se editan desde el panel: su
// estructura no es la del motor y sus puntos vienen de la planilla del club
// (scripts/import-circuito-ranking-sheet.ts). Se chequea ANTES de escribir.
async function assertPanelGeneratedBracket(supabase: AdminClient, categoryId: string) {
  if (!(await isPanelBracket(supabase, categoryId))) {
    throw new Error(
      "Este cuadro no se generó desde el panel (es un import histórico): sus resultados y puntos " +
        "vienen de Challonge y de la planilla del club, no se editan desde acá.",
    )
  }
}

async function isPanelBracket(supabase: AdminClient, categoryId: string): Promise<boolean> {
  const [{ data: participantRows, error: participantsError }, { data: matchRows, error: matchesError }] =
    await Promise.all([
      supabase.from("circuito_participants").select("id, seed").eq("category_id", categoryId),
      supabase.from("circuito_matches").select("*").eq("category_id", categoryId),
    ])
  if (participantsError || matchesError) throw new Error("Error al leer el cuadro.")

  const participants: CircuitoParticipant[] = (participantRows ?? []).map((p) => ({ id: p.id, seed: p.seed }))
  const matches = ((matchRows ?? []) as CircuitoMatchRow[]).map(toBracketSlotMatch)
  return isPanelGeneratedBracket(participants, matches, CIRCUITO_FORMAT_SPEC)
}
