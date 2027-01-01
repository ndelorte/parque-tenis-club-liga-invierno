"use server"

import { revalidatePath } from "next/cache"
import { revalidatePlayerProfiles } from "@/lib/data/players/revalidate"
import { z } from "zod"
import { isRequestFromAdmin } from "@/lib/auth/requireAdmin"
import { createAdminClient } from "@/lib/supabase/admin"
import { LOST_SCHEDULE_ERROR, readSchedule, scheduledLabels } from "@/lib/circuito/matchSchedule"
import { usesRules2027 } from "@/lib/circuito/season"
import { clearTieChoices } from "@/lib/data/circuito/zoneTies"
import { MASTER_KINDS, masterSlug, panelMasterKind, type MasterKind } from "@/lib/final-master/kinds"
import { masterCategories } from "@/lib/final-master/playedCategories"
import { pairName } from "@/lib/final-master/partner"
import {
  FINAL_MASTER_MAX_ENTRIES,
  FINAL_MASTER_MIN_ENTRIES,
  PLAYED_MATCH_OR_FILTER,
  drawFinalMaster,
  roundRobinPairs,
} from "@/lib/final-master/draw"
import { creditCoinsLater } from "@/lib/data/parque-coin/credit"
import { rankFinalMasterEntries, getFinalMasterCategorySummaries, getPlayedMasterCategories } from "@/lib/data/final-master"
import { FINAL_MASTER_FINISHED_LOCK_MESSAGE } from "@/lib/final-master/finish"
import { normalizeType } from "@/lib/data/mid-master/types"
import type { DbMmCategory, DbMmEdition, DbMmGroup, DbMmMatch, DbMmParticipant } from "@/lib/data/mid-master/types"

type ActionResult = { ok: true } | { ok: false; error: string }

const UNAUTHORIZED: ActionResult = { ok: false, error: "No autorizado." }

// Supabase sin tipado estricto para tablas mid_master_*
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function db() { return createAdminClient() as any }

// Después de cada cambio guardado: rearma las páginas y acredita lo que haya cambiado.
function revalidateAll() {
  creditCoinsLater()
  revalidatePath("/panel-circuito", "layout")
  revalidatePath("/circuito-del-parque", "layout")
  revalidatePlayerProfiles()
  // El tablero "En juego" de la home nombra al Final Master mientras está publicado.
  revalidatePath("/")
}

const INVALID_EDITION: ActionResult = { ok: false, error: "Torneo inválido; recargá la página." }
const isEditionId = (id: unknown): id is string => z.string().uuid().safeParse(id).success

const CONCURRENT_ERROR = "Otro cambio se hizo al mismo tiempo; recargá la página."
const READ_ERROR = "No se pudo verificar el estado de los cuadros; probá de nuevo."

function fail(message: string, error?: { message?: string; code?: string } | null): ActionResult {
  // 23505 = violación de unicidad (índices de las migraciones 019 y 020): dos cambios simultáneos.
  if (error?.code === "23505") return { ok: false, error: CONCURRENT_ERROR }
  return { ok: false, error: error?.message ? `${message} (${error.message})` : message }
}

function slugify(text: string): string {
  return (
    text
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "jugador"
  )
}

// Categoría + edición, validando que sea de un Master que se arma desde el panel.
async function loadCategory(
  categoryId: string,
): Promise<{ category: DbMmCategory; edition: DbMmEdition } | { error: string }> {
  const { data: category, error: catError } = await db().from("mid_master_categories").select("*").eq("id", categoryId).maybeSingle()
  if (catError) return { error: "No se pudo leer la categoría; probá de nuevo." }
  if (!category) return { error: "No se encontró la categoría." }
  const { data: edition, error: edError } = await db().from("mid_master_editions").select("*").eq("id", category.edition_id).maybeSingle()
  if (edError) return { error: "No se pudo leer la edición; probá de nuevo." }
  if (!edition || !panelMasterKind(edition)) {
    return { error: "La categoría no pertenece a un Master que se arme desde el panel." }
  }
  return { category: category as DbMmCategory, edition: edition as DbMmEdition }
}

// Fail-closed: null si la consulta falla (el llamador aborta; nunca se asume false).
async function hasDraw(categoryId: string): Promise<boolean | null> {
  const [parts, matches] = await Promise.all([
    db().from("mid_master_participants").select("id").eq("category_id", categoryId).not("group_name", "is", null).limit(1),
    db().from("mid_master_matches").select("id").eq("category_id", categoryId).limit(1),
  ])
  if (parts.error || matches.error) return null
  return (parts.data?.length ?? 0) > 0 || (matches.data?.length ?? 0) > 0
}

// ── Edición ──────────────────────────────────────────────────

const createSchema = z.object({ kind: z.enum(["final", "mid"]), year: z.number().int().min(2000).max(2100) })

// Crea el Final Master o, desde 2027, el Mid Master, como borrador. Desde 2027 lleva las
// categorías jugadas en el año (S8). Repetirla solo agrega lo que falta.
export async function createMasterEditionAction(kind: MasterKind, year: number): Promise<ActionResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  if (!createSchema.safeParse({ kind, year }).success) return { ok: false, error: "Año inválido." }
  if (kind === "mid" && !usesRules2027(year)) return { ok: false, error: "El Mid Master se crea desde el panel a partir de 2027." }
  const sb = db()
  const slug = masterSlug(kind, year)

  // Se lee antes de crear nada: sin saber qué se jugó no se crea.
  let wanted
  try {
    wanted = masterCategories(year, usesRules2027(year) ? await getPlayedMasterCategories(year) : [])
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "No se pudieron leer las categorías jugadas." }
  }
  if (wanted.length === 0) {
    return { ok: false, error: `Todavía no hay ninguna categoría con resultados en ${year}: el torneo se crea con las que se jugaron en el año.` }
  }

  const { data: existingEdition, error: edReadError } = await sb.from("mid_master_editions").select("*").eq("slug", slug).maybeSingle()
  if (edReadError) return fail("No se pudo leer la edición.", edReadError)
  if (existingEdition?.status === "finished") return { ok: false, error: FINAL_MASTER_FINISHED_LOCK_MESSAGE }
  let edition = existingEdition
  if (!edition) {
    const { data, error } = await sb
      .from("mid_master_editions")
      .insert({ slug, name: MASTER_KINDS[kind].name, year, status: "upcoming" })
      .select("*")
      .single()
    if (error || !data) return fail("No se pudo crear la edición.", error)
    edition = data
  }

  const { data: existingCats, error: catsError } = await sb
    .from("mid_master_categories")
    .select("id, slug")
    .eq("edition_id", edition.id)
  if (catsError) return fail("No se pudieron leer las categorías.", catsError)
  const have = new Set((existingCats ?? []).map((c: { slug: string }) => c.slug))

  const missing = wanted.filter((def) => !have.has(def.rankingSlug))
  if (missing.length > 0) {
    const { error } = await sb.from("mid_master_categories").insert(
      missing.map((def) => ({
        edition_id: edition.id,
        name: def.name,
        slug: def.rankingSlug,
        type: def.type,
        display_order: def.order,
        group_size: 4,
        is_active: true,
      })),
    )
    if (error) return fail("No se pudieron crear las categorías.", error)
  }

  // Las dos zonas de cada categoría (las que falten).
  const { data: cats, error: catsReadError } = await sb.from("mid_master_categories").select("id").eq("edition_id", edition.id)
  if (catsReadError) return fail("No se pudieron leer las categorías.", catsReadError)
  const catIds = (cats ?? []).map((c: { id: string }) => c.id)
  const { data: groups, error: groupsError } = await sb
    .from("mid_master_groups")
    .select("category_id, name")
    .in("category_id", catIds)
  if (groupsError) return fail("No se pudieron leer las zonas.", groupsError)
  const haveGroup = new Set((groups ?? []).map((g: { category_id: string; name: string }) => `${g.category_id}|${g.name}`))
  const newGroups = catIds.flatMap((id: string) =>
    [
      { name: "A", display_order: 1 },
      { name: "B", display_order: 2 },
    ]
      .filter((g) => !haveGroup.has(`${id}|${g.name}`))
      .map((g) => ({ category_id: id, ...g })),
  )
  if (newGroups.length > 0) {
    const { error } = await sb.from("mid_master_groups").insert(newGroups)
    if (error) return fail("No se pudieron crear las zonas.", error)
  }

  revalidateAll()
  return { ok: true }
}

// ── Inscriptos ───────────────────────────────────────────────

export async function addFinalMasterEntryAction(
  categoryId: string,
  playerId: string,
  player2Id?: string | null,
): Promise<ActionResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  const sb = db()
  const loaded = await loadCategory(categoryId)
  if ("error" in loaded) return { ok: false, error: loaded.error }
  const { category, edition } = loaded
  if (edition.status === "finished") return { ok: false, error: FINAL_MASTER_FINISHED_LOCK_MESSAGE }

  const isDouble = normalizeType(category.type) === "doubles"
  if (!playerId) return { ok: false, error: "Elegí un jugador." }
  // En dobles el compañero es opcional: sin él queda "A confirmar".
  const partnerId = isDouble && player2Id ? player2Id : null
  if (partnerId && partnerId === playerId) {
    return { ok: false, error: "Los dos jugadores de la pareja tienen que ser distintos." }
  }
  const ids = partnerId ? [playerId, partnerId] : [playerId]

  const drawn = await hasDraw(categoryId)
  if (drawn === null) return { ok: false, error: READ_ERROR }
  if (drawn) return { ok: false, error: "Los cuadros ya están armados. Primero deshacé los cuadros." }

  const { data: existing, error: existingError } = await sb
    .from("mid_master_participants")
    .select("id, player_id, player_2_id, display_order")
    .eq("category_id", categoryId)
  if (existingError) return fail("No se pudieron leer los inscriptos.", existingError)
  const rows = (existing ?? []) as Array<{ player_id: string | null; player_2_id: string | null; display_order: number | null }>

  if (rows.length >= FINAL_MASTER_MAX_ENTRIES) {
    return { ok: false, error: `La categoría ya tiene el máximo de ${FINAL_MASTER_MAX_ENTRIES} inscriptos.` }
  }
  const taken = new Set(rows.flatMap((r) => [r.player_id, r.player_2_id]).filter((x): x is string => !!x))
  if (ids.some((id) => taken.has(id))) {
    return { ok: false, error: "Ese jugador ya está inscripto en la categoría." }
  }

  const { data: players, error: playersError } = await sb.from("players").select("id, display_name").in("id", ids)
  if (playersError) return fail("No se pudieron leer los jugadores.", playersError)
  const nameOf = (id: string) => (players ?? []).find((p: { id: string }) => p.id === id)?.display_name as string | undefined
  const names = ids.map(nameOf)
  if (names.some((n) => !n)) return { ok: false, error: "No se encontró alguno de los jugadores." }
  const name = isDouble ? pairName(names[0] as string, names[1]) : (names[0] as string)

  const displayOrder = rows.reduce((max, r) => Math.max(max, r.display_order ?? 0), 0) + 1
  const { error } = await sb.from("mid_master_participants").insert({
    category_id: categoryId,
    name,
    slug: `${slugify(name)}-${Date.now().toString(36)}`,
    player_id: playerId,
    player_2_id: partnerId,
    display_order: displayOrder,
    group_name: null,
    is_active: true,
  })
  if (error) return fail("No se pudo agregar al inscripto.", error)

  revalidateAll()
  return { ok: true }
}

// Elige (o cambia) el compañero de una pareja de dobles. Sin cuadros armados se puede
// elegir o cambiar. Con cuadros armados solo se completa una pareja pendiente (player_2_id
// null, "A confirmar"): no se re-sortea, el puesto y la zona quedan como estaban; cambiar un
// compañero ya cargado exige deshacer los cuadros.
// El cruce player_id/player_2_id entre filas lo valida esta action (un solo admin);
// la migración 020 solo cubre player_2_id duplicado.
export async function setFinalMasterPartnerAction(participantId: string, player2Id: string): Promise<ActionResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  const sb = db()
  if (!player2Id) return { ok: false, error: "Elegí el compañero." }
  const { data: participant, error: partError } = await sb
    .from("mid_master_participants")
    .select("id, category_id, player_id, player_2_id")
    .eq("id", participantId)
    .maybeSingle()
  if (partError) return fail("No se pudo leer al inscripto.", partError)
  if (!participant) return { ok: false, error: "No se encontró al inscripto." }
  const loaded = await loadCategory(participant.category_id)
  if ("error" in loaded) return { ok: false, error: loaded.error }
  const { category, edition } = loaded
  if (edition.status === "finished") return { ok: false, error: FINAL_MASTER_FINISHED_LOCK_MESSAGE }
  const completingPending = !participant.player_2_id
  if (normalizeType(category.type) !== "doubles") {
    return { ok: false, error: "Solo las categorías de dobles tienen compañero." }
  }
  const drawn = await hasDraw(participant.category_id)
  if (drawn === null) return { ok: false, error: READ_ERROR }
  if (drawn && !completingPending) {
    return { ok: false, error: "Los cuadros ya están armados. Primero deshacé los cuadros." }
  }
  if (!participant.player_id) return { ok: false, error: "La pareja no tiene jugador 1 cargado." }
  if (player2Id === participant.player_id) {
    return { ok: false, error: "Los dos jugadores de la pareja tienen que ser distintos." }
  }

  const { data: others, error: othersError } = await sb
    .from("mid_master_participants")
    .select("id, player_id, player_2_id")
    .eq("category_id", participant.category_id)
    .neq("id", participantId)
  if (othersError) return fail("No se pudieron leer los inscriptos.", othersError)
  const taken = new Set(
    ((others ?? []) as Array<{ player_id: string | null; player_2_id: string | null }>)
      .flatMap((r) => [r.player_id, r.player_2_id])
      .filter((x): x is string => !!x),
  )
  if (taken.has(player2Id)) return { ok: false, error: "Ese jugador ya está inscripto en la categoría." }

  const { data: players, error: playersError } = await sb
    .from("players")
    .select("id, display_name")
    .in("id", [participant.player_id, player2Id])
  if (playersError) return fail("No se pudieron leer los jugadores.", playersError)
  const nameOf = (id: string) => (players ?? []).find((p: { id: string }) => p.id === id)?.display_name as string | undefined
  const name1 = nameOf(participant.player_id)
  const name2 = nameOf(player2Id)
  if (!name1 || !name2) return { ok: false, error: "No se encontró alguno de los jugadores." }

  const name = pairName(name1, name2)
  let update = sb
    .from("mid_master_participants")
    .update({ player_2_id: player2Id, name, slug: `${slugify(name)}-${Date.now().toString(36)}` })
    .eq("id", participantId)
  // Completar una pendiente no pisa a otro admin que ya la completó.
  if (completingPending) update = update.is("player_2_id", null)
  // Cambiar un compañero ya cargado: no pisa un sorteo simultáneo (group_name sigue null).
  else update = update.is("group_name", null)
  const { data: updated, error } = await update.select("id")
  if (error) return fail("No se pudo guardar el compañero.", error)
  if (!updated || updated.length === 0) {
    return {
      ok: false,
      error: completingPending
        ? "La pareja ya tiene compañero o no existe; recargá la página."
        : "Los cuadros ya están armados (o la pareja ya no existe). Primero deshacé los cuadros y recargá la página.",
    }
  }

  revalidateAll()
  return { ok: true }
}

export async function removeFinalMasterEntryAction(participantId: string): Promise<ActionResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  const sb = db()
  const { data: participant, error: partError } = await sb
    .from("mid_master_participants")
    .select("id, category_id")
    .eq("id", participantId)
    .maybeSingle()
  if (partError) return fail("No se pudo leer al inscripto.", partError)
  if (!participant) return { ok: false, error: "No se encontró al inscripto." }
  const loaded = await loadCategory(participant.category_id)
  if ("error" in loaded) return { ok: false, error: loaded.error }
  if (loaded.edition.status === "finished") return { ok: false, error: FINAL_MASTER_FINISHED_LOCK_MESSAGE }
  const drawn = await hasDraw(participant.category_id)
  if (drawn === null) return { ok: false, error: READ_ERROR }
  if (drawn) return { ok: false, error: "Los cuadros ya están armados. Primero deshacé los cuadros." }
  const { error } = await sb.from("mid_master_participants").delete().eq("id", participantId)
  if (error) return fail("No se pudo quitar al inscripto.", error)
  revalidateAll()
  return { ok: true }
}

// ── Cuadros ──────────────────────────────────────────────────

// Jugado = status played/walkover, o ganador o resultado cargados (isPlayedMatch).
// Fail-closed: null si la consulta falla.
async function hasPlayedMatches(categoryId: string): Promise<boolean | null> {
  const { data, error } = await db()
    .from("mid_master_matches")
    .select("id")
    .eq("category_id", categoryId)
    .or(PLAYED_MATCH_OR_FILTER)
    .limit(1)
  if (error) return null
  return (data?.length ?? 0) > 0
}

// `lostSchedule`: se borrarían partidos con día, hora o sede ya cargados (H2); el panel lo
// avisa y repite la acción con `confirmedLoss`.
type DrawResult = { ok: true } | { ok: false; error: string; lostSchedule?: string[] }

async function lostScheduleWarning(categoryId: string): Promise<DrawResult | null> {
  // select("*"): la sede no existe sin la migración 034.
  const { data, error } = await db().from("mid_master_matches").select("*").eq("category_id", categoryId)
  if (error || !data) return { ok: false, error: READ_ERROR }
  const lostSchedule = scheduledLabels((data as DbMmMatch[]).map(readSchedule))
  return lostSchedule.length > 0 ? { ok: false, error: LOST_SCHEDULE_ERROR, lostSchedule } : null
}

export async function drawFinalMasterCategoryAction(categoryId: string, confirmedLoss = false): Promise<DrawResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  const sb = db()
  const loaded = await loadCategory(categoryId)
  if ("error" in loaded) return { ok: false, error: loaded.error }
  const { category, edition } = loaded
  if (edition.status === "finished") return { ok: false, error: FINAL_MASTER_FINISHED_LOCK_MESSAGE }

  const played = await hasPlayedMatches(categoryId)
  if (played === null) return { ok: false, error: READ_ERROR }
  if (played) return { ok: false, error: "Ya hay partidos jugados: no se pueden rearmar los cuadros." }
  const blocked = confirmedLoss === true ? null : await lostScheduleWarning(categoryId)
  if (blocked) return blocked

  const { data: parts, error: partsError } = await sb
    .from("mid_master_participants")
    .select("*")
    .eq("category_id", categoryId)
    .order("display_order", { ascending: true })
  if (partsError) return fail("No se pudieron leer los inscriptos.", partsError)
  const participants = (parts ?? []) as DbMmParticipant[]
  if (participants.length < FINAL_MASTER_MIN_ENTRIES || participants.length > FINAL_MASTER_MAX_ENTRIES) {
    return {
      ok: false,
      error: `Para armar los cuadros hacen falta entre ${FINAL_MASTER_MIN_ENTRIES} y ${FINAL_MASTER_MAX_ENTRIES} inscriptos (hay ${participants.length}).`,
    }
  }

  const { data: groupRows, error: groupsError } = await sb.from("mid_master_groups").select("*").eq("category_id", categoryId)
  if (groupsError) return fail("No se pudieron leer las zonas.", groupsError)
  const groups = (groupRows ?? []) as DbMmGroup[]
  const groupA = groups.find((g) => g.name.trim().toUpperCase() === "A")
  const groupB = groups.find((g) => g.name.trim().toUpperCase() === "B")
  if (!groupA || !groupB) return { ok: false, error: "La categoría no tiene las zonas A y B. Creá de nuevo el torneo." }

  // El ranking se lee con throwOnError: si falla no se sortea (sería como si
  // nadie tuviera ranking y quedarían ordenados por orden de carga).
  let ranked
  try {
    ranked = await rankFinalMasterEntries(participants, category.slug, edition.year, { throwOnError: true })
  } catch {
    return { ok: false, error: "No se pudo leer el ranking; probá de nuevo." }
  }
  let draw
  try {
    draw = drawFinalMaster(ranked)
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "No se pudo hacer el sorteo." }
  }

  // Parte de cero: borra los partidos de un armado anterior y lo elegido en sus empates.
  try {
    if (usesRules2027(edition.year)) await clearTieChoices("master_category_id", categoryId)
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "No se pudieron borrar los empates anteriores." }
  }
  const { error: delError } = await sb.from("mid_master_matches").delete().eq("category_id", categoryId)
  if (delError) return fail("No se pudieron borrar los partidos anteriores.", delError)

  for (const d of draw) {
    const { error } = await sb.from("mid_master_participants").update({ seed: d.seed, group_name: d.zone }).eq("id", d.id)
    if (error) return fail("No se pudieron asignar las zonas.", error)
  }

  const zoneIds = (zone: "A" | "B") => draw.filter((d) => d.zone === zone).map((d) => d.id) // ya en orden de seed
  const sizeA = zoneIds("A").length
  const sizeB = zoneIds("B").length
  const { error: sizeError } = await sb
    .from("mid_master_categories")
    .update({ group_size: Math.max(sizeA, sizeB) })
    .eq("id", categoryId)
  if (sizeError) return fail("No se pudo actualizar el tamaño de las zonas.", sizeError)

  const zoneMatches = ([["A", groupA], ["B", groupB]] as const).flatMap(([zone, group]) =>
    roundRobinPairs(zoneIds(zone)).map(([p1, p2], i) => ({
      category_id: categoryId,
      group_id: group.id,
      phase: "group",
      match_order: i + 1,
      participant_1_id: p1,
      participant_2_id: p2,
      status: "pending",
    })),
  )
  const { error: zoneError } = await sb.from("mid_master_matches").insert(zoneMatches)
  if (zoneError) return fail("No se pudieron crear los partidos de zona.", zoneError)

  // Semis y final en llamadas separadas y en orden (el orden de carga fija
  // created_at, que es el desempate si match_order faltara).
  const knockout = [
    { phase: "semifinal", match_order: 1 },
    { phase: "semifinal", match_order: 2 },
    { phase: "final", match_order: 1 },
  ]
  for (const k of knockout) {
    const { error } = await sb.from("mid_master_matches").insert({
      category_id: categoryId,
      group_id: null,
      phase: k.phase,
      match_order: k.match_order,
      participant_1_id: null,
      participant_2_id: null,
      status: "pending",
    })
    if (error) return fail("No se pudo crear el cuadro final.", error)
  }

  revalidateAll()
  return { ok: true }
}

export async function undoFinalMasterDrawAction(categoryId: string, confirmedLoss = false): Promise<DrawResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  const sb = db()
  const loaded = await loadCategory(categoryId)
  if ("error" in loaded) return { ok: false, error: loaded.error }
  if (loaded.edition.status === "finished") return { ok: false, error: FINAL_MASTER_FINISHED_LOCK_MESSAGE }
  const played = await hasPlayedMatches(categoryId)
  if (played === null) return { ok: false, error: READ_ERROR }
  if (played) return { ok: false, error: "Ya hay partidos jugados: no se pueden deshacer los cuadros." }
  const blocked = confirmedLoss === true ? null : await lostScheduleWarning(categoryId)
  if (blocked) return blocked
  try {
    if (usesRules2027(loaded.edition.year)) await clearTieChoices("master_category_id", categoryId)
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "No se pudieron borrar los empates." }
  }
  const { error: delError } = await sb.from("mid_master_matches").delete().eq("category_id", categoryId)
  if (delError) return fail("No se pudieron borrar los partidos.", delError)
  const { error } = await sb
    .from("mid_master_participants")
    .update({ group_name: null, seed: null })
    .eq("category_id", categoryId)
  if (error) return fail("No se pudieron liberar las zonas.", error)
  revalidateAll()
  return { ok: true }
}

// ── Publicación ──────────────────────────────────────────────

export async function publishFinalMasterAction(editionId: string): Promise<ActionResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  if (!isEditionId(editionId)) return INVALID_EDITION
  const sb = db()
  const { data: edition, error: edError } = await sb.from("mid_master_editions").select("*").eq("id", editionId).maybeSingle()
  if (edError) return fail("No se pudo leer el torneo.", edError)
  if (!edition || !panelMasterKind(edition)) return { ok: false, error: "No se encontró el torneo." }
  if (edition.status === "finished") return { ok: false, error: "El torneo ya está finalizado; recargá la página." }
  if (edition.status !== "upcoming") return { ok: false, error: CONCURRENT_ERROR }

  let summaries
  try {
    summaries = await getFinalMasterCategorySummaries(editionId)
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "No se pudieron leer las categorías." }
  }

  const withEntries = summaries.filter((s) => s.entriesCount > 0)
  if (!withEntries.some((s) => s.drawComplete)) {
    return { ok: false, error: "Para publicar hace falta al menos una categoría con los cuadros armados." }
  }
  const problems = withEntries
    .map((s) => {
      if (s.entriesCount < FINAL_MASTER_MIN_ENTRIES || s.entriesCount > FINAL_MASTER_MAX_ENTRIES) {
        return `${s.category.name} (${s.entriesCount} inscriptos)`
      }
      if (!s.hasDraw) return `${s.category.name} (sin cuadros)`
      if (!s.drawComplete) return `${s.category.name} (cuadros incompletos: deshacé y volvé a armar)`
      return null
    })
    .filter((x): x is string => x !== null)
  if (problems.length > 0) {
    return {
      ok: false,
      error: `Faltan completar estas categorías: ${problems.join(", ")}. Cada categoría con inscriptos necesita entre ${FINAL_MASTER_MIN_ENTRIES} y ${FINAL_MASTER_MAX_ENTRIES} y los cuadros armados (las que no tienen inscriptos no se publican).`,
    }
  }

  // Solo pasa de borrador a publicado si nadie lo cambió mientras tanto.
  const { data: published, error } = await sb
    .from("mid_master_editions")
    .update({ status: "active" })
    .eq("id", editionId)
    .eq("status", "upcoming")
    .select("id")
  if (error) return fail("No se pudo publicar el torneo.", error)
  if (!published || published.length === 0) return { ok: false, error: CONCURRENT_ERROR }
  revalidateAll()
  return { ok: true }
}

export async function unpublishFinalMasterAction(editionId: string): Promise<ActionResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  if (!isEditionId(editionId)) return INVALID_EDITION
  const sb = db()
  const { data: edition, error: edError } = await sb.from("mid_master_editions").select("slug, status, year").eq("id", editionId).maybeSingle()
  if (edError) return fail("No se pudo leer el torneo.", edError)
  if (!edition || !panelMasterKind(edition)) return { ok: false, error: "No se encontró el torneo." }
  if (edition.status === "finished") {
    return { ok: false, error: "El torneo está finalizado: no se puede despublicar. Reabrilo primero." }
  }
  if (edition.status !== "active") return { ok: false, error: CONCURRENT_ERROR }
  const { data: updated, error } = await sb
    .from("mid_master_editions")
    .update({ status: "upcoming" })
    .eq("id", editionId)
    .eq("status", "active")
    .select("id")
  if (error) return fail("No se pudo despublicar el torneo.", error)
  if (!updated || updated.length === 0) return { ok: false, error: CONCURRENT_ERROR }
  revalidateAll()
  return { ok: true }
}

// ── Cierre ───────────────────────────────────────────────────

// Finalizar: publicado (active) → finalizado (finished). Advertir pero permitir:
// el panel muestra las categorías sin final jugada antes de confirmar, la action
// no las bloquea. El torneo sigue visible con sus resultados; solo deja de figurar
// como "en juego" en la home y en el Circuito.
export async function finishFinalMasterAction(editionId: string): Promise<ActionResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  if (!isEditionId(editionId)) return INVALID_EDITION
  const sb = db()
  const { data: edition, error: edError } = await sb.from("mid_master_editions").select("slug, status, year").eq("id", editionId).maybeSingle()
  if (edError) return fail("No se pudo leer el torneo.", edError)
  if (!edition || !panelMasterKind(edition)) return { ok: false, error: "No se encontró el torneo." }
  if (edition.status === "finished") return { ok: false, error: "El torneo ya está finalizado; recargá la página." }
  if (edition.status !== "active") {
    return { ok: false, error: "Solo se puede finalizar un torneo publicado. Publicalo primero." }
  }
  const { data: updated, error } = await sb
    .from("mid_master_editions")
    .update({ status: "finished" })
    .eq("id", editionId)
    .eq("status", "active")
    .select("id")
  if (error) return fail("No se pudo finalizar el torneo.", error)
  if (!updated || updated.length === 0) return { ok: false, error: CONCURRENT_ERROR }
  revalidateAll()
  return { ok: true }
}

// Reabrir: finalizado (finished) → publicado (active).
export async function reopenFinalMasterAction(editionId: string): Promise<ActionResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  if (!isEditionId(editionId)) return INVALID_EDITION
  const sb = db()
  const { data: edition, error: edError } = await sb.from("mid_master_editions").select("slug, status, year").eq("id", editionId).maybeSingle()
  if (edError) return fail("No se pudo leer el torneo.", edError)
  if (!edition || !panelMasterKind(edition)) return { ok: false, error: "No se encontró el torneo." }
  if (edition.status !== "finished") return { ok: false, error: "El torneo no está finalizado; recargá la página." }
  const { data: updated, error } = await sb
    .from("mid_master_editions")
    .update({ status: "active" })
    .eq("id", editionId)
    .eq("status", "finished")
    .select("id")
  if (error) return fail("No se pudo reabrir el torneo.", error)
  if (!updated || updated.length === 0) return { ok: false, error: CONCURRENT_ERROR }
  revalidateAll()
  return { ok: true }
}
