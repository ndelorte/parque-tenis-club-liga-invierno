import {
  isPlannedAmericano,
  parseAmericanoSlug,
  type PublicAmericano,
  type PublicAmericanoResult,
} from "@/lib/circuito/americanoPages"
import type { CategoryAmericano } from "@/lib/circuito/americanoPoints"
import { moveAmericano } from "@/lib/circuito/americanoSeason"
import {
  americanoCategories,
  americanoResultsProblem,
  awardsPoints,
  openRegistrationProblem,
  publishProblem,
  WINNER_TEAM_MAX,
  type AmericanoKind,
  type AmericanoResult,
  type AmericanoStep,
} from "@/lib/circuito/americanos"
import { AMERICANOS_CALENDAR_2027 } from "@/lib/circuito/calendar2027"
import { MIGRATION_035_MESSAGE, MIGRATION_036_MESSAGE } from "@/lib/circuito/pendingMigrations"
import { usesRules2027 } from "@/lib/circuito/season"
import { getProfileDirectory } from "@/lib/data/players/directory"
import { fetchAllRows } from "@/lib/data/fetchAll"
import { getArgentinaDateKey } from "@/lib/dates/argentina"
import { isDateOnly } from "@/lib/dates/dateOnly"
import { isMissingColumnError } from "@/lib/playoffs/migration021"
import { isMissingTableError } from "@/lib/playoffs/migration022"
import { createAdminClient } from "@/lib/supabase/admin"
import { createPublicClient } from "@/lib/supabase/public"
import { withRowLinks } from "@/lib/players/profiles/links"
import type { Database } from "@/lib/supabase/types"

// Americanos del Circuito (migración 035). Los resultados de uno sin terminar no se
// publican ni suman: la base no los deja leer con la clave pública y acá se piden solo los
// terminados.

type Tables = Database["public"]["Tables"]
type AmericanoRow = Tables["circuito_americanos"]["Row"]

// ── Lecturas para el Ranking y la Carrera ────────────────────────────────────

type Published = Pick<AmericanoRow, "id" | "date" | "kind">

// Los terminados que suman puntos, jugados entre esos dos años. Sin la migración, ninguno;
// otro error se lanza: un ranking al que le faltan puntos no se distingue de uno correcto.
async function readPublished(from: number, to: number): Promise<Published[]> {
  const { data, error } = await fetchAllRows<Published>((first, last) =>
    createPublicClient()
      .from("circuito_americanos")
      .select("id, date, kind")
      .eq("status", "finished")
      .eq("awards_points", true)
      .gte("date", `${from}-01-01`)
      .lte("date", `${to}-12-31`)
      .order("id")
      .range(first, last),
  )
  if (isMissingTableError(error)) return []
  if (error || !data) throw new Error(`Error leyendo los americanos: ${error?.message ?? "sin datos"}`)
  return data
}

async function readResults<T>(
  americanos: readonly Published[],
  columns: string,
  only?: { column: "player_id" | "circuito_americano_categories.category_slug"; value: string },
): Promise<T[]> {
  if (americanos.length === 0) return []
  const { data, error } = await fetchAllRows<T>((first, last) => {
    const query = createPublicClient()
      .from("circuito_americano_results")
      .select(columns)
      .in("circuito_americano_categories.americano_id", americanos.map((a) => a.id))
    return (only ? query.eq(only.column, only.value) : query)
      .order("id")
      .range(first, last)
  })
  if (error || !data) throw new Error(`Error leyendo los resultados de los americanos: ${error?.message ?? "sin datos"}`)
  return data
}

/** Los americanos que suman en una categoría del Ranking, con sus resultados. */
export async function getCategoryAmericanos(categorySlug: string, from: number, to: number): Promise<CategoryAmericano[]> {
  const americanos = await readPublished(from, to)
  const results = await readResults<{
    player_id: string
    step: AmericanoStep
    players: { display_name: string } | null
    circuito_americano_categories: { americano_id: string }
  }>(
    americanos,
    "player_id, step, players(display_name), circuito_americano_categories!inner(americano_id, category_slug)",
    { column: "circuito_americano_categories.category_slug", value: categorySlug },
  )
  return americanos.flatMap(({ id, date, kind }) => {
    const own = results.filter((r) => r.circuito_americano_categories.americano_id === id)
    if (own.length === 0) return []
    return [
      {
        americanoId: id,
        date,
        kind,
        results: own.map((r) => ({ playerId: r.player_id, playerName: r.players?.display_name ?? "—", step: r.step })),
      },
    ]
  })
}

/** Slugs de las categorías donde alguien, o ese jugador, sumó en un americano de esos años. */
export async function getAmericanoCategorySlugs(from: number, to: number, playerId = ""): Promise<string[]> {
  const rows = await readResults<{ circuito_americano_categories: { category_slug: string } }>(
    await readPublished(from, to),
    "circuito_americano_categories!inner(americano_id, category_slug)",
    playerId ? { column: "player_id", value: playerId } : undefined,
  )
  return [...new Set(rows.map((r) => r.circuito_americano_categories.category_slug))]
}

// ── Lecturas de la sección pública ───────────────────────────────────────────

function toPublicAmericano(row: AmericanoRow, categories: readonly { id: string; category_slug: string }[]): PublicAmericano {
  const { id, date, kind, status, registration_open, registration_closes_on, winner_team, calendar_date } = row
  return {
    id,
    date,
    kind,
    status,
    registration_open,
    registration_closes_on,
    // Antes de publicar, el equipo ganador no sale de acá. Sin la migración 036 no llega.
    winner_team: status === "finished" && !awardsPoints(kind) ? (winner_team ?? null) : null,
    calendar_date,
    categories: categories.map((c) => ({ id: c.id, slug: c.category_slug })),
  }
}

/**
 * Todos los americanos, por fecha, con sus categorías. Sin la migración 035, ninguno; otro
 * error se lanza, para no dejar guardada una página que diga que no hay ninguno abierto.
 */
export async function getPublicAmericanos(): Promise<PublicAmericano[]> {
  const supabase = createPublicClient()
  const [americanos, categories] = await Promise.all([
    supabase.from("circuito_americanos").select("*").order("date").order("kind"),
    fetchAllRows<{ id: string; americano_id: string; category_slug: string }>((from, to) =>
      supabase.from("circuito_americano_categories").select("id, americano_id, category_slug").order("id").range(from, to),
    ),
  ])
  if (isMissingTableError(americanos.error)) return []
  if (americanos.error || categories.error || !categories.data) throw new Error("No se pudieron leer los americanos.")
  const rows = categories.data
  return (americanos.data as AmericanoRow[]).map((a) => toPublicAmericano(a, rows.filter((c) => c.americano_id === a.id)))
}

/**
 * Los mismos, para las páginas de los torneos: si no se pueden leer, ninguno. Los torneos
 * mensuales y su inscripción no dependen de los americanos.
 */
export async function getAmericanosOrNone(): Promise<PublicAmericano[]> {
  return getPublicAmericanos().catch(() => {
    console.error("No se pudieron leer los americanos: la página sale sin ellos")
    return []
  })
}

/**
 * Los mismos, para la página de la temporada. Una falla de lectura se lanza, y la página guardada
 * antes sigue publicada. Al compilar no hay ninguna guardada: sale con las fechas del calendario.
 */
export async function getAmericanosForSeasonPage(): Promise<PublicAmericano[]> {
  return process.env.NEXT_PHASE === "phase-production-build" ? getAmericanosOrNone() : getPublicAmericanos()
}

/** El de esa dirección, o null si no existe (o falta la 035). Una falla de lectura se lanza. */
export async function getPublicAmericanoBySlug(slug: string): Promise<PublicAmericano | null> {
  const found = parseAmericanoSlug(slug)
  if (!found) return null
  const supabase = createPublicClient()
  const failed = () => new Error("No se pudo leer el americano.")
  const { data, error } = await supabase
    .from("circuito_americanos")
    .select("*")
    .eq("date", found.date)
    .eq("kind", found.kind)
    .maybeSingle()
  if (isMissingTableError(error)) return null
  if (error) throw failed()
  const americano = data as AmericanoRow | null
  if (!americano) return null
  const categories = await supabase
    .from("circuito_americano_categories")
    .select("id, category_slug")
    .eq("americano_id", americano.id)
  if (categories.error) throw failed()
  return toPublicAmericano(americano, categories.data)
}

/** Los resultados de uno ya publicado; de otro no se piden. */
export async function getPublicAmericanoResults(americano: PublicAmericano): Promise<PublicAmericanoResult[]> {
  if (americano.status !== "finished") return []
  const [results, directory] = await Promise.all([
    readEntrantResults(createPublicClient(), americano.categories.map((c) => c.id)),
    getProfileDirectory(),
  ])
  return results.map(({ categoryId, step, players }) => ({
    categoryId,
    step,
    players: players.map((p) => p.displayName),
    ...(directory && { links: withRowLinks(players, directory).map((p) => p.links?.[0] ?? null) }),
  }))
}

/** Resultados de esas categorías, un renglón por jugador o por pareja. */
async function readEntrantResults(
  supabase: ReturnType<typeof createPublicClient>,
  categoryIds: string[],
): Promise<(AmericanoPanelResult & { categoryId: string })[]> {
  if (categoryIds.length === 0) return []
  const { data, error } = await fetchAllRows<{
    category_id: string
    player_id: string
    step: AmericanoStep
    pair_id: string | null
    pair_order: number | null
    players: { display_name: string } | null
  }>((from, to) =>
    supabase
      .from("circuito_americano_results")
      .select("category_id, player_id, step, pair_id, pair_order, players(display_name)")
      .in("category_id", categoryIds)
      .order("id")
      .range(from, to),
  )
  if (error || !data) throw new Error("No se pudo leer el americano.")
  const groups = Map.groupBy(data, (r) => `${r.category_id}:${r.pair_id ?? r.player_id}`)
  return [...groups.values()].map((group) => ({
    categoryId: group[0].category_id,
    step: group[0].step,
    players: group
      .toSorted((a, b) => (a.pair_order ?? 0) - (b.pair_order ?? 0))
      .map((r) => ({ id: r.player_id, displayName: r.players?.display_name ?? "Ficha sin nombre" })),
  }))
}

// ── Lecturas del panel ───────────────────────────────────────────────────────
// Con la service role: incluyen los resultados sin publicar. Solo para /panel-circuito.

/** Todos, por fecha; null si falta la migración 035. */
export async function getAmericanosForPanel(): Promise<
  Pick<AmericanoRow, "id" | "date" | "kind" | "status" | "registration_open" | "calendar_date">[] | null
> {
  const { data, error } = await createAdminClient()
    .from("circuito_americanos")
    .select("*") // calendar_date llega solo si se corrió la migración 037
    .order("date")
    .order("kind")
  if (isMissingTableError(error)) return null
  if (error || !data) throw new Error("No se pudieron leer los americanos.")
  return data
}

export interface AmericanoPanelResult {
  step: AmericanoStep
  players: { id: string; displayName: string }[] // en dobles y mixto, en el orden de la pareja
}

export interface AmericanoPanelDetail {
  id: string
  date: string
  kind: AmericanoKind
  status: "upcoming" | "finished"
  registrationOpen: boolean
  closesOn: string | null
  winnerTeam: string | null | undefined // undefined: falta la migración 036
  categories: { id: string; slug: string; results: AmericanoPanelResult[] }[]
}

/** Un americano con sus categorías y resultados, o null si no existe (o falta la 035). */
export async function getAmericanoForPanel(id: string): Promise<AmericanoPanelDetail | null> {
  const supabase = createAdminClient()
  const failed = () => new Error("No se pudo leer el americano.")
  const [americano, categories] = await Promise.all([
    // Con `*`, winner_team llega solo si se corrió la migración 036.
    supabase.from("circuito_americanos").select("*").eq("id", id).maybeSingle(),
    supabase.from("circuito_americano_categories").select("id, category_slug").eq("americano_id", id),
  ])
  if (isMissingTableError(americano.error)) return null
  if (americano.error || categories.error) throw failed()
  if (!americano.data) return null

  const rows = categories.data
  const results = await readEntrantResults(supabase, rows.map((c) => c.id))
  const { date, kind, status, registration_open, registration_closes_on, winner_team } = americano.data
  return {
    id,
    date,
    kind,
    status,
    registrationOpen: registration_open,
    closesOn: registration_closes_on,
    winnerTeam: winner_team,
    categories: rows.map((c) => ({
      id: c.id,
      slug: c.category_slug,
      results: results.filter((r) => r.categoryId === c.id).map(({ step, players }) => ({ step, players })),
    })),
  }
}

// ── Escrituras del panel ─────────────────────────────────────────────────────
// Solo desde el servidor, con la service role (app/actions/circuito-americanos.ts).

export type AmericanoWriteResult = { ok: true } | { ok: false; error: string }

const fail = (error: string) => ({ ok: false as const, error })
const NOT_FOUND = fail("No se encontró el americano.")

// Solo el código del error: el detalle puede traer datos de una ficha.
function writeFailed(what: string, error: { code?: string }) {
  if (isMissingTableError(error)) return fail(MIGRATION_035_MESSAGE)
  console.error(`${what}:`, error.code || "sin código")
  return fail("No se pudo guardar el cambio. Probá de nuevo.")
}

const isUniqueViolation = (error: { code?: string }) => error.code === "23505"
const isForeignKeyViolation = (error: { code?: string }) => error.code === "23503"

type AdminClient = ReturnType<typeof createAdminClient>

const readAmericano = (supabase: AdminClient, id: string) =>
  supabase.from("circuito_americanos").select("id, date, kind, status, registration_open").eq("id", id).maybeSingle()

const INVALID_DATE = "Elegí una fecha válida, desde 2027."
const REPEATED = "Ya hay un americano de esa modalidad en esa fecha."
const isAmericanoDate = (date: string) => isDateOnly(date) && usesRules2027(Number(date.slice(0, 4)))

/**
 * Crea un americano sin categorías y con la inscripción cerrada. En una fecha y modalidad del
 * calendario es el de esa fecha, también si se cargó a mano.
 */
export async function createAmericano(input: {
  date: string
  kind: AmericanoKind
}): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  if (!isAmericanoDate(input.date)) return fail(INVALID_DATE)
  const insert = (place: { calendar_date?: string }) =>
    createAdminClient()
      .from("circuito_americanos")
      .insert({ date: input.date, kind: input.kind, awards_points: awardsPoints(input.kind), ...place })
      .select("id")
      .single()
  const planned = isPlannedAmericano(input)
  let { data, error } = await insert(planned ? { calendar_date: input.date } : {})
  // Falta la migración 037, o ese lugar del calendario es de uno que se movió: se crea sin él.
  if (planned && error && (isMissingColumnError(error) || isUniqueViolation(error))) ({ data, error } = await insert({}))
  if (error && isUniqueViolation(error)) return fail(REPEATED)
  if (error || !data) return writeFailed("No se creó un americano", error ?? {})
  return { ok: true, id: data.id }
}

/**
 * Corrige la fecha, con las mismas reglas que al crearlo. Publicado no se puede: cambiaría
 * desde cuándo y hasta cuándo suman sus puntos. Guarda de qué fecha del calendario viene
 * (migración 037): sin ella se corrige igual, y la original vuelve a figurar sin crear.
 */
export async function setAmericanoDate(americanoId: string, date: string): Promise<AmericanoWriteResult> {
  if (!isAmericanoDate(date)) return fail(INVALID_DATE)
  const supabase = createAdminClient()
  const what = "No se cambió la fecha de un americano"
  const PUBLISHED = fail("Este americano ya está publicado: volvé atrás la publicación para corregir la fecha.")
  const table = () => supabase.from("circuito_americanos")
  const { data: americano, error: readError } = await table().select("*").eq("id", americanoId).maybeSingle()
  if (readError) return writeFailed(what, readError)
  if (!americano) return NOT_FOUND
  if (americano.status === "finished") return PUBLISHED

  const values: Tables["circuito_americanos"]["Update"] = { date }
  if (americano.calendar_date !== undefined) {
    const { data: sameKind, error: othersError } = await table().select("*").eq("kind", americano.kind)
    if (othersError) return writeFailed(what, othersError)
    const moved = moveAmericano(AMERICANOS_CALENDAR_2027, americano, sameKind.filter((a) => a.id !== americanoId), date)
    if (!moved.ok) return moved
    values.calendar_date = moved.calendarDate
  }
  const { data, error } = await table().update(values).eq("id", americanoId).eq("status", "upcoming").select("id")
  if (error && isUniqueViolation(error)) return fail(REPEATED)
  if (error) return writeFailed(what, error)
  return data.length > 0 ? { ok: true } : PUBLISHED // se publicó mientras tanto
}

/**
 * Deja al americano con exactamente esas categorías, elegidas entre las de su modalidad.
 * Las que ya estaban conservan sus inscripciones y resultados; una que los tenga no se
 * puede quitar (lo impide la base). A uno publicado no se le agregan: primero se vuelve
 * atrás la publicación.
 */
export async function setAmericanoCategories(americanoId: string, slugs: readonly string[]): Promise<AmericanoWriteResult> {
  const supabase = createAdminClient()
  const what = "No se guardaron las categorías de un americano"
  const { data: americano, error } = await readAmericano(supabase, americanoId)
  if (error) return writeFailed(what, error)
  if (!americano) return NOT_FOUND

  if (!awardsPoints(americano.kind)) return fail("El Aniversario es por equipos: no lleva categorías.")
  if (slugs.length === 0 && americano.registration_open)
    return fail("La inscripción está abierta: cerrala antes de sacar todas las categorías.")

  const allowed = americanoCategories(americano.kind, Number(americano.date.slice(0, 4))).map((c) => c.slug)
  if (slugs.some((slug) => !allowed.includes(slug))) return fail("Hay una categoría que no es de la modalidad de este americano.")

  const categories = () => supabase.from("circuito_americano_categories")
  const { data: current, error: readError } = await categories().select("id, category_slug").eq("americano_id", americanoId)
  if (readError) return writeFailed(what, readError)

  const added = [...new Set(slugs)].filter((slug) => !current.some((c) => c.category_slug === slug))
  if (added.length > 0 && americano.status === "finished")
    return fail("Este americano ya está publicado: no se le pueden agregar categorías. Volvé atrás la publicación primero.")

  // Primero se quitan: si no se puede, no cambió nada.
  const removed = current.filter((c) => !slugs.includes(c.category_slug)).map((c) => c.id)
  if (removed.length > 0) {
    const { error: removeError } = await categories().delete().in("id", removed)
    if (removeError && isForeignKeyViolation(removeError))
      return fail("No se cambió nada: una de las categorías que quitaste ya tiene resultados o inscripciones.")
    if (removeError) return writeFailed(what, removeError)
  }
  if (added.length > 0) {
    const { error: addError } = await categories().upsert(
      added.map((category_slug) => ({ americano_id: americanoId, category_slug })),
      { onConflict: "americano_id,category_slug", ignoreDuplicates: true },
    )
    if (addError) return writeFailed(what, addError)
  }
  return { ok: true }
}

/**
 * Reemplaza los resultados de una categoría por estos. Se pueden corregir también con el
 * americano terminado: suman enseguida. Primero guarda los nuevos y después borra los que
 * sobran, así una falla en el medio no pierde nada y se arregla guardando de nuevo.
 */
export async function saveAmericanoResults(
  americanoCategoryId: string,
  results: readonly AmericanoResult[],
): Promise<AmericanoWriteResult> {
  const supabase = createAdminClient()
  const what = "No se guardaron los resultados de un americano"
  const { data: category, error: categoryError } = await supabase
    .from("circuito_americano_categories")
    .select("id, americano_id")
    .eq("id", americanoCategoryId)
    .maybeSingle()
  if (categoryError) return writeFailed(what, categoryError)
  if (!category) return fail("No se encontró la categoría del americano.")
  const { data: americano, error } = await readAmericano(supabase, category.americano_id)
  if (error) return writeFailed(what, error)
  if (!americano) return NOT_FOUND

  const problem = americanoResultsProblem(americano.kind, results)
  if (problem) return fail(problem)
  if (results.length === 0 && americano.status === "finished")
    return fail("Este americano ya está publicado: para dejar una categoría sin resultados, primero volvé atrás la publicación.")

  const table = () => supabase.from("circuito_americano_results")
  const { data: previous, error: readError } = await table().select("id, player_id").eq("category_id", americanoCategoryId)
  if (readError) return writeFailed(what, readError)

  const rows = results.flatMap(({ step, playerIds }) => {
    const pair_id = playerIds.length > 1 ? crypto.randomUUID() : null
    return playerIds.map((player_id, i) => ({
      category_id: americanoCategoryId,
      player_id,
      step,
      pair_id,
      pair_order: pair_id ? (i === 0 ? (1 as const) : (2 as const)) : null,
    }))
  })
  if (rows.length > 0) {
    const { error: saveError } = await table().upsert(rows, { onConflict: "category_id,player_id" })
    if (saveError && isForeignKeyViolation(saveError))
      return fail("No se encontró la ficha de un jugador. Actualizá la página y probá de nuevo.")
    if (saveError) return writeFailed(what, saveError)
  }
  const kept = new Set(rows.map((r) => r.player_id))
  const removed = previous.filter((r) => !kept.has(r.player_id)).map((r) => r.id)
  if (removed.length > 0) {
    const { error: removeError } = await table().delete().in("id", removed)
    if (removeError) return writeFailed(what, removeError)
  }
  return { ok: true }
}

/**
 * Publica los resultados: el americano queda terminado y desde ahí suma. Hace falta que ya
 * se haya jugado y que alguna de sus categorías tenga resultados (el Aniversario no las tiene,
 * y se publica con o sin ganador). En las que no tienen, no suma nadie. `published: false` lo
 * vuelve a dejar sin publicar.
 */
export async function setAmericanoPublished(americanoId: string, published: boolean): Promise<AmericanoWriteResult> {
  const supabase = createAdminClient()
  const what = "No se publicó un americano"
  if (published) {
    const { data: americano, error } = await readAmericano(supabase, americanoId)
    if (error) return writeFailed(what, error)
    if (!americano) return NOT_FOUND
    const { data: categories, error: categoriesError } = await supabase
      .from("circuito_americano_categories")
      .select("id")
      .eq("americano_id", americanoId)
    if (categoriesError) return writeFailed(what, categoriesError)
    const { data: results, error: resultsError } = await supabase
      .from("circuito_americano_results")
      .select("category_id")
      .in("category_id", categories.map((c) => c.id))
    if (resultsError) return writeFailed(what, resultsError)
    const withResults = new Set(results.map((r) => r.category_id)).size
    const { kind, date } = americano
    const problem = publishProblem({ kind, date, categories: categories.length, withResults }, getArgentinaDateKey())
    if (problem) return fail(problem)
  }
  // Terminado no recibe inscripciones: se cierra en la misma escritura. Al volver atrás queda cerrada.
  return updateAmericano(americanoId, published ? { status: "finished", registration_open: false } : { status: "upcoming" }, what)
}

/**
 * Equipo ganador del Aniversario, o null para borrarlo. Desde el día en que se juega, y
 * también con el Aniversario publicado. No suma puntos.
 */
export async function setAmericanoWinner(americanoId: string, name: string | null): Promise<AmericanoWriteResult> {
  const winner_team = name?.trim().replace(/\s+/g, " ") || null
  if (winner_team && winner_team.length > WINNER_TEAM_MAX)
    return fail(`El nombre del equipo puede tener hasta ${WINNER_TEAM_MAX} letras.`)
  const what = "No se guardó el ganador de un Aniversario"
  const { data: americano, error } = await readAmericano(createAdminClient(), americanoId)
  if (error) return writeFailed(what, error)
  if (!americano) return NOT_FOUND
  if (awardsPoints(americano.kind)) return fail("El equipo ganador se carga solo en el Aniversario.")
  if (winner_team && americano.date > getArgentinaDateKey())
    return fail("Todavía no se jugó: el equipo ganador se carga desde el día de su fecha.")
  return updateAmericano(americanoId, { winner_team }, what)
}

/** Abre o cierra la inscripción. Se hace siempre a mano, como en los torneos mensuales. */
export async function setAmericanoRegistrationOpen(americanoId: string, open: boolean): Promise<AmericanoWriteResult> {
  const what = "No se guardó la inscripción de un americano"
  if (open) {
    const supabase = createAdminClient()
    const { data: americano, error } = await readAmericano(supabase, americanoId)
    if (error) return writeFailed(what, error)
    if (!americano) return NOT_FOUND
    const { data: categories, error: categoriesError } = await supabase
      .from("circuito_americano_categories")
      .select("id")
      .eq("americano_id", americanoId)
    if (categoriesError) return writeFailed(what, categoriesError)
    const problem = openRegistrationProblem({ kind: americano.kind, status: americano.status, categories: categories.length })
    if (problem) return fail(problem)
  }
  return updateAmericano(americanoId, { registration_open: open }, what)
}

/** Fecha de cierre "AAAA-MM-DD", o null para no mostrar ninguna. Solo informa. */
export async function setAmericanoRegistrationClosesOn(americanoId: string, date: string | null): Promise<AmericanoWriteResult> {
  const what = "No se guardó el cierre de un americano"
  const { data: americano, error } = await readAmericano(createAdminClient(), americanoId)
  if (error) return writeFailed(what, error)
  if (!americano) return NOT_FOUND
  if (!awardsPoints(americano.kind)) return fail("El Aniversario no lleva inscripción.")
  return updateAmericano(americanoId, { registration_closes_on: date }, what)
}

async function updateAmericano(
  id: string,
  values: Tables["circuito_americanos"]["Update"],
  what: string,
): Promise<AmericanoWriteResult> {
  const { data, error } = await createAdminClient().from("circuito_americanos").update(values).eq("id", id).select("id")
  if (isMissingColumnError(error)) return fail(MIGRATION_036_MESSAGE)
  if (error) return writeFailed(what, error)
  return data.length > 0 ? { ok: true } : NOT_FOUND
}
