import { createPublicClient } from "@/lib/supabase/public"
import { createAdminClient } from "@/lib/supabase/admin"
import { deriveEditionStatus, statusForMonth } from "@/lib/circuito/editionStatus"
import type { CategoryStatusMatch } from "@/lib/circuito/categoryStatus"
import { usesRules2027 } from "@/lib/circuito/season"
import { landingEditionStatus } from "@/lib/circuito/tournamentLanding"
import { MIGRATION_028_MESSAGE, MIGRATION_031_DATE_MESSAGE } from "@/lib/circuito/pendingMigrations"
import { isMissingColumnError } from "@/lib/playoffs/migration021"
import type { CircuitoEditionRow, CircuitoMatchRow } from "./types"
import { createFixedCategoriesForEdition } from "./categories"

const PAGE = 1000

// Categorías de varias ediciones con sus partidos, en pocas consultas. null si
// no hay categorías o falla la lectura.
async function readCategoriesWithMatches<M>(
  editionIds: string[],
  matchColumns: string,
): Promise<{ editionId: string; drawSize: number | null; matches: M[] }[] | null> {
  const supabase = createPublicClient()

  const { data: categoryRows } = await supabase
    .from("circuito_categories")
    .select("id, edition_id, draw_size")
    .in("edition_id", editionIds)
  const categories = categoryRows as { id: string; edition_id: string; draw_size: number | null }[] | null
  if (!categories || categories.length === 0) return null

  const matchesByCategory = new Map<string, M[]>()
  const ids = categories.map((c) => c.id)
  for (let i = 0; i < ids.length; i += 40) {
    const chunk = ids.slice(i, i + 40)
    for (let from = 0; ; from += PAGE) {
      const { data: matchRows } = await supabase
        .from("circuito_matches")
        .select(matchColumns)
        .in("category_id", chunk)
        .order("id")
        .range(from, from + PAGE - 1)
      const data = matchRows as unknown as (M & { category_id: string })[] | null
      if (!data) return null
      for (const m of data) {
        const list = matchesByCategory.get(m.category_id) ?? []
        list.push(m)
        matchesByCategory.set(m.category_id, list)
      }
      if (data.length < PAGE) break
    }
  }

  return categories.map((c) => ({
    editionId: c.edition_id,
    drawSize: c.draw_size,
    matches: matchesByCategory.get(c.id) ?? [],
  }))
}

// Pisa el status guardado con el que sale de los resultados cargados (ver
// deriveEditionStatus). Si una edición no tiene cuadros, queda el guardado.
async function withDerivedStatus(editions: CircuitoEditionRow[]): Promise<CircuitoEditionRow[]> {
  if (editions.length === 0) return editions
  const categories = await readCategoriesWithMatches<CategoryStatusMatch>(
    editions.map((e) => e.id),
    "category_id, bracket, round_number, zone, participant_a_id, participant_b_id, winner_id, score",
  )
  if (!categories) return editions
  return editions.map((e) => {
    const derived = deriveEditionStatus(categories.filter((c) => c.editionId === e.id))
    return derived ? { ...e, status: derived } : e
  })
}

// La entrada, la página de torneos y la línea de la temporada tienen que decir lo
// mismo que la landing de cada torneo (landingEditionStatus): desde 2027, una
// edición "terminada" con una zona en "Empate, a definir" sigue en juego, y una
// "en juego" sin ningún partido está por jugarse.
export async function withLandingStatus(editions: CircuitoEditionRow[]): Promise<CircuitoEditionRow[]> {
  const doubtful = editions.filter(
    (e) => e.status === "active" || (e.status === "finished" && usesRules2027(e.year)),
  )
  if (doubtful.length === 0) return editions
  const categories = await readCategoriesWithMatches<CircuitoMatchRow>(doubtful.map((e) => e.id), "*")
  if (!categories) return editions
  return editions.map((e) =>
    doubtful.includes(e)
      ? { ...e, status: landingEditionStatus(e, categories.filter((c) => c.editionId === e.id)) }
      : e,
  )
}

export async function getCircuitoEditions(): Promise<CircuitoEditionRow[]> {
  const supabase = createPublicClient()
  const { data, error } = await supabase
    .from("circuito_editions")
    .select("*")
    .order("year", { ascending: false })
    .order("month", { ascending: false })

  if (error || !data) return []
  return withDerivedStatus(data)
}

export async function getCircuitoEditionBySlug(slug: string): Promise<CircuitoEditionRow | null> {
  const supabase = createPublicClient()
  const { data, error } = await supabase
    .from("circuito_editions")
    .select("*")
    .eq("slug", slug)
    .maybeSingle()

  if (error || !data) return null
  return (await withDerivedStatus([data]))[0]
}

/**
 * La edición para inscribirse, con el mismo estado que muestran las pantallas que
 * llevan al formulario. null: no existe. Una falla de lectura se lanza, para no
 * decir "no existe" o "está cerrada" cuando no se pudo leer.
 */
export async function getEditionForRegistration(slug: string): Promise<CircuitoEditionRow | null> {
  const { data, error } = await createPublicClient().from("circuito_editions").select("*").eq("slug", slug).maybeSingle()
  if (error) throw new Error(`No se pudo leer la edición (${error.code || "sin código"}).`)
  return data && (await withLandingStatus(await withDerivedStatus([data])))[0]
}

type SettingResult = { ok: true } | { ok: false; error: string }

async function updateRegistrationSetting(
  editionId: string,
  values: { registration_open: boolean } | { registration_closes_on: string | null },
  missingMigration: string,
): Promise<SettingResult> {
  const { data, error } = await createAdminClient()
    .from("circuito_editions")
    .update(values)
    .eq("id", editionId)
    .select("id")
  if (isMissingColumnError(error)) return { ok: false, error: missingMigration }
  if (error) {
    console.error("No se guardó la inscripción de una edición del Circuito:", error.code || "sin código")
    return { ok: false, error: "No se pudo guardar el cambio. Probá de nuevo." }
  }
  return (data ?? []).length > 0 ? { ok: true } : { ok: false, error: "No se encontró la edición." }
}

/** Abre o cierra la inscripción de una edición (migración 028). Se hace siempre a mano. */
export function setRegistrationOpen(editionId: string, open: boolean): Promise<SettingResult> {
  return updateRegistrationSetting(editionId, { registration_open: open }, MIGRATION_028_MESSAGE)
}

/** Fecha de cierre "AAAA-MM-DD", o null para no mostrar ninguna. Solo informa (migración 031). */
export function setRegistrationClosesOn(editionId: string, date: string | null): Promise<SettingResult> {
  return updateRegistrationSetting(editionId, { registration_closes_on: date }, MIGRATION_031_DATE_MESSAGE)
}

export async function createCircuitoEdition(input: {
  slug: string
  name: string
  month: number
  year: number
}): Promise<CircuitoEditionRow> {
  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from("circuito_editions")
    .insert({
      slug: input.slug,
      name: input.name,
      month: input.month,
      year: input.year,
      status: statusForMonth(input.year, input.month),
    })
    .select("*")
    .single()

  if (error || !data) throw new Error(`Error al crear la edición: ${error?.message ?? "sin datos"}`)

  await createFixedCategoriesForEdition(data.id, input.year)
  return data
}
