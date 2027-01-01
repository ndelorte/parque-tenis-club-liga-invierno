"use server"

// Fixture de la fase regular de la Liga desde el panel (sin importar un CSV).
// Toda action valida el rol admin en la primera sentencia (admin-guard.test.ts).
//
// Las fechas y series se crean SIN día ni hora: el organizador los carga después
// en la sección Fixture. Las filas quedan igual a las que crea el importador
// (scripts/import-fixture.ts): rounds en `scheduled` y series en `scheduled`,
// sin WO. No hay migraciones: "borrar las fechas" arrastra sus series por el
// `on delete cascade` de series.round_id.

import { revalidatePath } from "next/cache"
import { revalidateLigaPages } from "@/lib/data/players/revalidate"
import { z } from "zod"
import { isRequestFromAdmin } from "@/lib/auth/requireAdmin"
import { createAdminClient } from "@/lib/supabase/admin"
import { clearStandingsSnapshot } from "@/lib/data/standings"
import { generateRoundRobin } from "@/lib/liga/fixture/generateRoundRobin"
import { seriesHasResult } from "@/lib/liga/fixture/seriesHasResult"

const NO_AUTH = "No autorizado"
const INVALID = "Los datos no son válidos. Recargá la página y probá de nuevo."
const READ_ERROR = "No se pudo leer la información. Revisá la conexión y probá de nuevo."

type Admin = ReturnType<typeof createAdminClient>

export type FixtureGeneratorState = {
  categoryName: string
  /** Equipos activos de la categoría, ordenados por nombre. */
  teams: { id: string; name: string }[]
  /** La categoría ya tiene fechas de la fase regular. */
  hasRegularFixture: boolean
  roundsCount: number
  seriesCount: number
  /** Alguna serie regular ya tiene resultado o está en juego. */
  hasResults: boolean
}

export type FixtureStateResult =
  | { success: true; state: FixtureGeneratorState }
  | { success: false; error: string }

export type GenerateFixtureResult =
  | { success: true; roundsCreated: number; seriesCreated: number }
  | { success: false; error: string }

export type DeleteFixtureResult =
  | { success: true; roundsDeleted: number; seriesDeleted: number; warning?: string }
  | { success: false; error: string }

const categoryIdSchema = z.object({ categoryId: z.uuid() })
const generateSchema = z.object({
  categoryId: z.uuid(),
  legs: z.union([z.literal(1), z.literal(2)]),
  teamIds: z.array(z.uuid()).min(2).max(40),
})

function revalidate() {
  revalidatePath("/panel-liga")
  revalidateLigaPages()
  revalidatePath("/")
}

// La categoría tiene que existir y ser de la edición activa.
async function loadActiveCategory(
  db: Admin,
  categoryId: string,
): Promise<{ ok: true; name: string } | { ok: false; error: string }> {
  const { data: category, error: categoryError } = await db
    .from("categories")
    .select("id, name, tournament_id")
    .eq("id", categoryId)
    .maybeSingle()
  if (categoryError) return { ok: false, error: READ_ERROR }
  if (!category) return { ok: false, error: "No encontramos la categoría." }

  const { data: tournament, error: tournamentError } = await db
    .from("tournaments")
    .select("id, status")
    .eq("id", category.tournament_id)
    .maybeSingle()
  if (tournamentError) return { ok: false, error: READ_ERROR }
  if (!tournament || tournament.status !== "active") {
    return { ok: false, error: "La categoría no es de la edición activa." }
  }
  return { ok: true, name: category.name as string }
}

async function loadActiveTeams(
  db: Admin,
  categoryId: string,
): Promise<{ ok: true; teams: { id: string; name: string }[] } | { ok: false; error: string }> {
  const { data, error } = await db
    .from("teams")
    .select("id, name")
    .eq("category_id", categoryId)
    .eq("active", true)
    .order("name")
  if (error) return { ok: false, error: READ_ERROR }
  return { ok: true, teams: (data ?? []) as { id: string; name: string }[] }
}

type RegularFixtureStatus = {
  roundIds: string[]
  seriesCount: number
  seriesWithResult: number
}

// Fechas y series de la fase regular de la categoría, y cuántas series tienen
// resultado (estado jugada/WO/en juego, ganador cargado o filas en court_matches).
async function loadRegularFixtureStatus(
  db: Admin,
  categoryId: string,
): Promise<{ ok: true; status: RegularFixtureStatus } | { ok: false; error: string }> {
  const { data: rounds, error: roundsError } = await db
    .from("rounds")
    .select("id")
    .eq("category_id", categoryId)
    .eq("phase", "regular")
  if (roundsError) return { ok: false, error: READ_ERROR }

  const roundIds = ((rounds ?? []) as { id: string }[]).map((r) => r.id)
  if (roundIds.length === 0) {
    return { ok: true, status: { roundIds, seriesCount: 0, seriesWithResult: 0 } }
  }

  const { data: series, error: seriesError } = await db
    .from("series")
    .select("id, status, is_general_walkover, winner_team_id, walkover_winner_team_id")
    .in("round_id", roundIds)
  if (seriesError) return { ok: false, error: READ_ERROR }
  const seriesRows = (series ?? []) as {
    id: string
    status: string
    is_general_walkover: boolean | null
    winner_team_id: string | null
    walkover_winner_team_id: string | null
  }[]

  const withCourts = new Map<string, number>()
  if (seriesRows.length > 0) {
    const { data: courts, error: courtsError } = await db
      .from("court_matches")
      .select("series_id")
      .in(
        "series_id",
        seriesRows.map((s) => s.id),
      )
    if (courtsError) return { ok: false, error: READ_ERROR }
    for (const c of (courts ?? []) as { series_id: string }[]) {
      withCourts.set(c.series_id, (withCourts.get(c.series_id) ?? 0) + 1)
    }
  }

  const seriesWithResult = seriesRows.filter((s) =>
    seriesHasResult({ ...s, courtMatchCount: withCourts.get(s.id) ?? 0 }),
  ).length

  return { ok: true, status: { roundIds, seriesCount: seriesRows.length, seriesWithResult } }
}

// ——— Estado para la pantalla ———

export async function getFixtureGeneratorState(categoryId: string): Promise<FixtureStateResult> {
  if (!(await isRequestFromAdmin())) return { success: false, error: NO_AUTH }

  const parsed = categoryIdSchema.safeParse({ categoryId })
  if (!parsed.success) return { success: false, error: INVALID }

  const db = createAdminClient()

  const category = await loadActiveCategory(db, parsed.data.categoryId)
  if (!category.ok) return { success: false, error: category.error }

  const teams = await loadActiveTeams(db, parsed.data.categoryId)
  if (!teams.ok) return { success: false, error: teams.error }

  const fixture = await loadRegularFixtureStatus(db, parsed.data.categoryId)
  if (!fixture.ok) return { success: false, error: fixture.error }

  return {
    success: true,
    state: {
      categoryName: category.name,
      teams: teams.teams,
      hasRegularFixture: fixture.status.roundIds.length > 0,
      roundsCount: fixture.status.roundIds.length,
      seriesCount: fixture.status.seriesCount,
      hasResults: fixture.status.seriesWithResult > 0,
    },
  }
}

// ——— Generar ———

export async function generateRegularFixture(input: {
  categoryId: string
  legs: 1 | 2
  teamIds: string[]
}): Promise<GenerateFixtureResult> {
  if (!(await isRequestFromAdmin())) return { success: false, error: NO_AUTH }

  const parsed = generateSchema.safeParse(input)
  if (!parsed.success) return { success: false, error: INVALID }
  const { categoryId, legs, teamIds } = parsed.data

  if (new Set(teamIds).size !== teamIds.length) {
    return { success: false, error: "Hay un equipo repetido en el orden. Recargá la página y probá de nuevo." }
  }

  const db = createAdminClient()

  const category = await loadActiveCategory(db, categoryId)
  if (!category.ok) return { success: false, error: category.error }

  // El conjunto de equipos tiene que ser exactamente el de los activos de la
  // categoría (leídos de la base, no de lo que mande el navegador).
  const active = await loadActiveTeams(db, categoryId)
  if (!active.ok) return { success: false, error: active.error }
  if (active.teams.length < 2) {
    return { success: false, error: "La categoría necesita al menos 2 equipos activos para armar el fixture." }
  }
  const activeIds = new Set(active.teams.map((t) => t.id))
  const sameTeams = teamIds.length === activeIds.size && teamIds.every((id) => activeIds.has(id))
  if (!sameTeams) {
    return {
      success: false,
      error: "Los equipos de la categoría cambiaron. Recargá la página para ver la lista actualizada.",
    }
  }

  // Si ya hay fechas de la fase regular no se pisa nada.
  const { data: existing, error: existingError } = await db
    .from("rounds")
    .select("id")
    .eq("category_id", categoryId)
    .eq("phase", "regular")
    .limit(1)
  if (existingError) return { success: false, error: READ_ERROR }
  if ((existing ?? []).length > 0) {
    return {
      success: false,
      error: "Esta categoría ya tiene fechas cargadas. Para rehacerlas, borrá primero el fixture.",
    }
  }

  let plan
  try {
    plan = generateRoundRobin(teamIds, legs)
  } catch {
    return { success: false, error: "No se pudo armar el fixture con esos equipos." }
  }

  const { data: createdRounds, error: roundsError } = await db
    .from("rounds")
    .insert(
      plan.map((round) => ({
        category_id: categoryId,
        phase: "regular",
        round_number: round.number,
        name: round.name,
        scheduled_date: null,
        status: "scheduled",
      })),
    )
    .select("id, round_number")
  if (roundsError || !createdRounds) {
    // 23505 = unique violation: otro organizador (o un doble envío) ya generó las fechas.
    if (roundsError?.code === "23505") {
      return {
        success: false,
        error: "El fixture de esta categoría ya fue generado. Recargá la página para verlo.",
      }
    }
    return { success: false, error: "No se pudieron crear las fechas. No se guardó nada; probá de nuevo." }
  }

  const roundIds = (createdRounds as { id: string; round_number: number }[]).map((r) => r.id)
  const idByNumber = new Map(
    (createdRounds as { id: string; round_number: number }[]).map((r) => [r.round_number, r.id]),
  )

  const seriesRows = plan.flatMap((round) =>
    round.series.map((s) => ({
      round_id: idByNumber.get(round.number),
      category_id: categoryId,
      home_team_id: s.homeTeamId,
      away_team_id: s.awayTeamId,
      scheduled_date: null,
      scheduled_time: null,
      status: "scheduled",
      is_general_walkover: false,
    })),
  )

  const { error: seriesError } = await db.from("series").insert(seriesRows)
  if (seriesError) {
    // Deshacer: borrar las fechas creadas arrastra sus series.
    const { error: rollbackError } = await db.from("rounds").delete().in("id", roundIds)
    revalidate()
    return {
      success: false,
      error: rollbackError
        ? "No se pudieron crear los cruces y tampoco se pudieron deshacer las fechas. Entrá a Fixture y usá “Borrar fixture y volver a generar”."
        : "No se pudieron crear los cruces. No se guardó nada; probá de nuevo.",
    }
  }

  revalidate()
  return { success: true, roundsCreated: plan.length, seriesCreated: seriesRows.length }
}

// ——— Borrar ———

export async function deleteRegularFixture(input: { categoryId: string }): Promise<DeleteFixtureResult> {
  if (!(await isRequestFromAdmin())) return { success: false, error: NO_AUTH }

  const parsed = categoryIdSchema.safeParse(input)
  if (!parsed.success) return { success: false, error: INVALID }
  const { categoryId } = parsed.data

  const db = createAdminClient()

  const category = await loadActiveCategory(db, categoryId)
  if (!category.ok) return { success: false, error: category.error }

  const fixture = await loadRegularFixtureStatus(db, categoryId)
  if (!fixture.ok) return { success: false, error: fixture.error }
  const { roundIds, seriesCount, seriesWithResult } = fixture.status

  if (roundIds.length === 0) {
    return { success: false, error: "Esta categoría no tiene fixture de la fase regular." }
  }
  if (seriesWithResult > 0) {
    return {
      success: false,
      error: `No se puede borrar: ${seriesWithResult === 1 ? "hay 1 serie" : `hay ${seriesWithResult} series`} con resultado cargado o en juego. El fixture solo se puede rehacer mientras no se haya jugado nada.`,
    }
  }

  // Solo la fase regular: los playoffs (otras fases) no se tocan.
  const { error: deleteError } = await db.from("rounds").delete().in("id", roundIds)
  if (deleteError) {
    return { success: false, error: "No se pudo borrar el fixture. Revisá la conexión y probá de nuevo." }
  }

  // El fixture ya se borró. Se limpia también el snapshot de posiciones para que
  // el sitio no muestre filas viejas; si falla, se avisa pero el borrado vale.
  let warning: string | undefined
  try {
    await clearStandingsSnapshot(categoryId)
  } catch {
    warning =
      "El fixture se borró, pero no se pudo limpiar la tabla de posiciones. Si hace falta, usá “Recalcular tabla” en Resultados."
  }

  revalidate()
  return { success: true, roundsDeleted: roundIds.length, seriesDeleted: seriesCount, warning }
}
