import type { SupabaseClient } from "@supabase/supabase-js"
import { mergeInDrawRanking, type DrawRanking } from "@/lib/circuito/drawSeeding"
import { REGISTRATION_ENTRIES_TABLE } from "@/lib/circuito/registration/types"
import { fetchAllRows } from "@/lib/data/fetchAll"
import { pairName } from "@/lib/final-master/partner"
import { mergeRankingPoints } from "@/lib/data/circuito/ranking"
import { isMissingColumnError } from "@/lib/playoffs/migration021"
import { isMissingTableError } from "@/lib/playoffs/migration022"
import { assertUuids } from "@/lib/uuid"

// Cliente de servicio, tipado o no (lo usan la app y los scripts).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = SupabaseClient<any, any, any>

export interface MergeSummary {
  keepId: string
  dropId: string
  circuitoParticipants: number
  rankingRows: number
  teamPlayers: number
  courtMatches: number
  finalMasterParticipants: number
  playerPrivate: number // fila de DNI movida (0 o 1)
  ligaRegistrationPlayers: number
  interparquePlayers: number
  raceExclusions: number // Carreras del Circuito de las que estaba afuera
  americanoResults: number // resultados de americanos del Circuito
  americanoRegistrations: number // inscripciones a americanos confirmadas con la ficha
  // false: falta la migración 024 y la redirección de la ficha no quedó guardada.
  redirectRecorded: boolean
  redirectsRepointed: number // redirecciones previas hacia dropId
}

async function must<T>(op: PromiseLike<{ data: T | null; error: { message: string } | null }>, what: string): Promise<T> {
  const { data, error } = await op
  if (error) throw new Error(`${what}: ${error.message}`)
  return (data ?? ([] as unknown)) as T
}

// Redirección de la ficha que se va (migración 024, se corre a mano). Sin
// cadenas: lo que apuntaba a `dropId` pasa a apuntar a `keepId`.
async function recordRedirect(db: Db, keepId: string, dropId: string): Promise<{ recorded: boolean; repointed: number }> {
  const missing = { recorded: false, repointed: 0 }

  const repointed = await db.from("player_redirects").update({ new_player_id: keepId }).eq("new_player_id", dropId).select("old_player_id")
  if (isMissingTableError(repointed.error)) return missing
  if (repointed.error) throw new Error(`Actualizando redirecciones: ${repointed.error.message}`)
  const rows = await must<Array<{ slug: string | null }>>(
    db.from("players").select("slug").eq("id", dropId),
    "Leyendo el slug",
  )
  await must(
    db.from("player_redirects").upsert(
      { old_player_id: dropId, new_player_id: keepId, old_slug: rows[0]?.slug ?? null },
      { onConflict: "old_player_id" },
    ),
    "Guardando la redirección",
  )
  return { recorded: true, repointed: repointed.data?.length ?? 0 }
}

// Fuera de la Carrera de una categoría (migración 031, se corre a mano): la decisión
// del organizador sigue a la persona. unique (category_slug, year, player_id).
async function moveRaceExclusions(db: Db, keepId: string, dropId: string): Promise<number> {
  const found = await db.from("circuito_race_exclusions").select("id, category_slug, year").eq("player_id", dropId)
  if (isMissingTableError(found.error)) return 0
  if (found.error) throw new Error(`Leyendo las Carreras: ${found.error.message}`)
  const rows = (found.data ?? []) as Array<{ id: string; category_slug: string; year: number }>
  if (rows.length === 0) return 0
  const keep = await must<Array<{ category_slug: string; year: number }>>(
    db.from("circuito_race_exclusions").select("category_slug, year").eq("player_id", keepId),
    "Leyendo las Carreras",
  )
  for (const row of rows) {
    const table = db.from("circuito_race_exclusions")
    const repeated = keep.some((k) => k.category_slug === row.category_slug && k.year === row.year)
    await must((repeated ? table.delete() : table.update({ player_id: keepId })).eq("id", row.id).select("id"), "Moviendo las Carreras")
  }
  return rows.length
}

// El Ranking con el que se sorteó cada categoría (migración 032, se corre a mano): si no
// siguiera a la ficha que queda, al rehacer el sorteo esa persona no sería preclasificada.
async function moveInDrawRankings(db: Db, keepId: string, dropId: string): Promise<void> {
  const { data, error } = await fetchAllRows<DrawRanking & { category_id: string }>((from, to) =>
    db.from("circuito_draw_rankings").select("category_id, positions, choices").order("category_id").range(from, to),
  )
  if (isMissingTableError(error)) return
  if (error) throw new Error(`Leyendo los sorteos: ${error.message}`)
  for (const { category_id, positions, choices } of data ?? []) {
    if (positions[dropId] === undefined && !choices.some((c) => c.among.includes(dropId))) continue
    await must(
      db
        .from("circuito_draw_rankings")
        .update(mergeInDrawRanking({ positions, choices }, keepId, dropId))
        .eq("category_id", category_id)
        .select("category_id"),
      "Moviendo el sorteo",
    )
  }
}

// Lo que ocultó de su perfil (migración 040, se corre a mano): si lo pidió en cualquiera de las
// dos fichas, sigue oculto en la que queda.
async function mergeProfileVisibility(db: Db, keepId: string, dropId: string): Promise<void> {
  const { data, error } = await db
    .from("player_profile_visibility")
    .select("player_id, show_record, show_titles")
    .in("player_id", [keepId, dropId])
  if (isMissingTableError(error)) return
  if (error) throw new Error(`Leyendo qué muestra el perfil: ${error.message}`)
  const rows = (data ?? []) as Array<{ player_id: string; show_record: boolean; show_titles: boolean }>
  if (!rows.some((r) => r.player_id === dropId)) return
  await must(
    db.from("player_profile_visibility").upsert(
      { player_id: keepId, show_record: rows.every((r) => r.show_record), show_titles: rows.every((r) => r.show_titles) },
      { onConflict: "player_id" },
    ),
    "Guardando qué muestra el perfil",
  )
}

// Unifica dos fichas de la misma persona: todo lo que apuntaba a `dropId`
// pasa a `keepId` (inscripciones y puntos del Circuito, equipos, canchas e
// inscripciones online de la Liga y de los americanos, DNI, vínculo de Interparque), se registra la
// redirección y la ficha sobrante se desactiva (no se borra, por si hay que
// deshacer). Si `finalName` viene, `keepId` queda con ese nombre.
//
// Parque Coin (migración 038): el libro no se toca, es solo-agregar. Los movimientos
// quedan en la ficha que se va y cuentan para la que queda por la redirección que se
// guarda acá: así los leen lib/data/parque-coin y la función del canje. Si las dos
// tenían acreditado el mismo hecho (la racha de un mes), la próxima conciliación
// revierte el que sobra, en la ficha donde está anotado: así se puede deshacer la
// unión. Por eso la 038 exige la 024.
//
// Sin transacciones en el cliente de Supabase: cada paso es idempotente (se
// puede volver a correr si algo falla a mitad).
export async function mergePlayers(db: Db, keepId: string, dropId: string, finalName?: string): Promise<MergeSummary> {
  if (keepId === dropId) throw new Error("No se puede unificar un jugador consigo mismo.")
  assertUuids("mergePlayers", keepId, dropId) // se interpolan en filtros .or()
  const summary: MergeSummary = {
    keepId, dropId, circuitoParticipants: 0, rankingRows: 0, teamPlayers: 0, courtMatches: 0, finalMasterParticipants: 0,
    playerPrivate: 0, ligaRegistrationPlayers: 0, interparquePlayers: 0, raceExclusions: 0, americanoResults: 0, americanoRegistrations: 0,
    redirectRecorded: false, redirectsRepointed: 0,
  }

  // La ficha que queda tiene que ser la vigente: ni inactiva ni ya unida a otra
  // (los datos quedarían en una ficha que no se muestra).
  const keeper = await must<Array<{ active: boolean }>>(
    db.from("players").select("active").eq("id", keepId),
    "Leyendo la ficha que queda",
  )
  const mergedBefore = await db.from("player_redirects").select("new_player_id").eq("old_player_id", keepId)
  if (mergedBefore.error && !isMissingTableError(mergedBefore.error)) {
    throw new Error(`Leyendo redirecciones: ${mergedBefore.error.message}`)
  }
  if (mergedBefore.data?.length) {
    throw new Error("La ficha elegida para quedar ya fue unificada con otra: usá la ficha vigente.")
  }
  if (keeper[0]?.active === false) {
    throw new Error("La ficha elegida para quedar está inactiva: reactivala o elegí la otra.")
  }

  // Final Master: índices únicos (category_id, player_id) y (category_id, player_2_id). Si
  // ambas fichas están en la misma categoría no se puede mover sin duplicar: se falla antes
  // de escribir nada, para resolverlo a mano.
  const fmDrop = await must<Array<{ id: string; category_id: string }>>(
    db.from("mid_master_participants").select("id, category_id").or(`player_id.eq.${dropId},player_2_id.eq.${dropId}`),
    "Leyendo inscripciones del Final Master",
  )
  if (fmDrop.length > 0) {
    const fmKeep = await must<Array<{ category_id: string }>>(
      db.from("mid_master_participants").select("category_id").or(`player_id.eq.${keepId},player_2_id.eq.${keepId}`),
      "Leyendo inscripciones del Final Master",
    )
    const keepCats = new Set(fmKeep.map((r) => r.category_id))
    if (fmDrop.some((r) => keepCats.has(r.category_id))) {
      throw new Error(
        "Las dos fichas están inscriptas en la misma categoría del Final Master: quitá una inscripción antes de unificar.",
      )
    }
  }

  // Americanos (migración 035, se corre a mano): unique (category_id, player_id). Con las dos
  // fichas en la misma categoría no se sabe cuál resultado vale: también se falla antes.
  const americanos = await db
    .from("circuito_americano_results")
    .select("id, category_id, player_id")
    .in("player_id", [keepId, dropId])
  if (americanos.error && !isMissingTableError(americanos.error)) {
    throw new Error(`Leyendo los americanos: ${americanos.error.message}`)
  }
  const americanoRows = (americanos.data ?? []) as Array<{ id: string; category_id: string; player_id: string }>
  const dropAmericanos = americanoRows.filter((r) => r.player_id === dropId)
  if (dropAmericanos.some((d) => americanoRows.some((r) => r.player_id === keepId && r.category_id === d.category_id))) {
    throw new Error(
      "Las dos fichas tienen un resultado en la misma categoría de un americano: quitá uno antes de unificar.",
    )
  }

  // Fichas de las inscripciones a americanos (migración 036, se corre a mano). Una pareja no
  // puede quedar con la misma persona dos veces.
  const pairs = await db
    .from(REGISTRATION_ENTRIES_TABLE)
    .select("id, player_id, player_2_id")
    .or(`player_id.eq.${dropId},player_2_id.eq.${dropId}`)
  if (pairs.error && !isMissingTableError(pairs.error) && !isMissingColumnError(pairs.error)) {
    throw new Error(`Leyendo las inscripciones a americanos: ${pairs.error.message}`)
  }
  const dropPairs = (pairs.data ?? []) as Array<{ id: string; player_id: string | null; player_2_id: string | null }>
  if (dropPairs.some((p) => [p.player_id, p.player_2_id].includes(keepId))) {
    throw new Error("Las dos fichas están inscriptas como pareja en un americano: corregí esa inscripción antes de unificar.")
  }

  // Interparque (migración 039): una ficha por edición. También se falla antes de escribir nada.
  const links = await db.from("interparque_players").select("edition_id, player_id").in("player_id", [keepId, dropId])
  if (links.error && !isMissingTableError(links.error) && !isMissingColumnError(links.error)) {
    throw new Error(`Leyendo Interparque: ${links.error.message}`)
  }
  const linkRows = (links.data ?? []) as Array<{ edition_id: string; player_id: string }>
  if (linkRows.some((d) => d.player_id === dropId && linkRows.some((k) => k.player_id === keepId && k.edition_id === d.edition_id))) {
    throw new Error("Las dos fichas están elegidas en la misma edición de Interparque: quitá una antes de unificar.")
  }

  // DNI (dato privado, único): dos DNI distintos son dos personas distintas.
  // También se comprueba antes de escribir nada.
  const dnis = await must<Array<{ player_id: string; dni: string }>>(
    db.from("player_private").select("player_id, dni").in("player_id", [keepId, dropId]),
    "Leyendo datos privados",
  )
  const keepDni = dnis.find((r) => r.player_id === keepId)
  const dropDni = dnis.find((r) => r.player_id === dropId)
  if (keepDni && dropDni && keepDni.dni !== dropDni.dni) {
    throw new Error("Las dos fichas tienen DNI distintos: son dos personas distintas y no se pueden unificar.")
  }

  // Puntos de ranking (solo ranking.ts puede escribir esa tabla).
  summary.rankingRows = await mergeRankingPoints(db, keepId, dropId)

  // Inscripciones del Circuito (single: player_id; dobles: player_id o player_2_id).
  for (const column of ["player_id", "player_2_id"] as const) {
    const moved = await must<Array<{ id: string }>>(
      db.from("circuito_participants").update({ [column]: keepId }).eq(column, dropId).select("id"),
      "Moviendo inscripciones",
    )
    summary.circuitoParticipants += moved.length
  }

  // Final Master (el nombre de la pareja se recalcula más abajo).
  for (const column of ["player_id", "player_2_id"] as const) {
    const moved = await must<Array<{ id: string }>>(
      db.from("mid_master_participants").update({ [column]: keepId }).eq(column, dropId).select("id"),
      "Moviendo inscripciones del Final Master",
    )
    summary.finalMasterParticipants += moved.length
  }

  // Equipos de la Liga: unique (team_id, player_id).
  const dropTeams = await must<Array<{ id: string; team_id: string }>>(
    db.from("team_players").select("id, team_id").eq("player_id", dropId),
    "Leyendo equipos",
  )
  const keepTeams = await must<Array<{ team_id: string }>>(
    db.from("team_players").select("team_id").eq("player_id", keepId),
    "Leyendo equipos",
  )
  for (const row of dropTeams) {
    if (keepTeams.some((k) => k.team_id === row.team_id)) {
      await must(db.from("team_players").delete().eq("id", row.id).select("id"), "Quitando duplicado de equipo")
    } else {
      await must(db.from("team_players").update({ player_id: keepId }).eq("id", row.id).select("id"), "Moviendo de equipo")
    }
    summary.teamPlayers++
  }

  for (const column of ["home_player_1_id", "home_player_2_id", "away_player_1_id", "away_player_2_id"] as const) {
    const moved = await must<Array<{ id: string }>>(
      db.from("court_matches").update({ [column]: keepId }).eq(column, dropId).select("id"),
      "Moviendo canchas",
    )
    summary.courtMatches += moved.length
  }

  // DNI: pasa a la ficha que queda si ella no tiene.
  if (dropDni && !keepDni) {
    const moved = await must<Array<{ player_id: string }>>(
      db.from("player_private").update({ player_id: keepId }).eq("player_id", dropId).select("player_id"),
      "Moviendo el DNI",
    )
    summary.playerPrivate = moved.length
  }

  // Inscripciones online de la Liga.
  const movedRegistrations = await must<Array<{ id: string }>>(
    db.from("liga_registration_players").update({ resolved_player_id: keepId }).eq("resolved_player_id", dropId).select("id"),
    "Moviendo inscripciones de la Liga",
  )
  summary.ligaRegistrationPlayers = movedRegistrations.length

  // Interparque: la columna player_id la crea la migración 024.
  const interparque = await db.from("interparque_players").update({ player_id: keepId }).eq("player_id", dropId).select("id")
  if (interparque.error && !isMissingColumnError(interparque.error)) {
    throw new Error(`Moviendo el vínculo de Interparque: ${interparque.error.message}`)
  }
  summary.interparquePlayers = interparque.data?.length ?? 0

  summary.raceExclusions = await moveRaceExclusions(db, keepId, dropId)
  if (dropAmericanos.length > 0) {
    const moved = await must<Array<{ id: string }>>(
      db.from("circuito_americano_results").update({ player_id: keepId }).eq("player_id", dropId).select("id"),
      "Moviendo los americanos",
    )
    summary.americanoResults = moved.length
  }
  for (const pair of dropPairs) {
    const column = pair.player_id === dropId ? "player_id" : "player_2_id"
    await must(
      db.from(REGISTRATION_ENTRIES_TABLE).update({ [column]: keepId }).eq("id", pair.id).select("id"),
      "Moviendo las inscripciones a americanos",
    )
    summary.americanoRegistrations++
  }
  await moveInDrawRankings(db, keepId, dropId)
  await mergeProfileVisibility(db, keepId, dropId)

  const parts = finalName ? finalName.trim().replace(/\s+/g, " ") : null
  if (parts) {
    const [firstName, ...rest] = parts.split(" ")
    await must(
      db.from("players").update({ display_name: parts, first_name: firstName, last_name: rest.join(" ") }).eq("id", keepId).select("id"),
      "Guardando el nombre",
    )
  }
  await must(db.from("players").update({ active: false }).eq("id", dropId).select("id"), "Desactivando la ficha repetida")

  const redirect = await recordRedirect(db, keepId, dropId)
  summary.redirectRecorded = redirect.recorded
  summary.redirectsRepointed = redirect.repointed

  // El nombre de cada inscripción del Circuito es una copia: se recalcula.
  const affected = await must<Array<{ id: string; player_id: string | null; player_2_id: string | null }>>(
    db.from("circuito_participants").select("id, player_id, player_2_id").or(`player_id.eq.${keepId},player_2_id.eq.${keepId}`),
    "Leyendo inscripciones",
  )
  const ids = [...new Set(affected.flatMap((p) => [p.player_id, p.player_2_id]).filter((id): id is string => !!id))]
  const players = ids.length
    ? await must<Array<{ id: string; display_name: string }>>(db.from("players").select("id, display_name").in("id", ids), "Leyendo jugadores")
    : []
  const nameOf = (id: string) => players.find((p) => p.id === id)?.display_name ?? "?"
  for (const p of affected) {
    if (!p.player_id) continue
    const displayName = p.player_2_id ? `${nameOf(p.player_id)} / ${nameOf(p.player_2_id)}` : nameOf(p.player_id)
    await must(db.from("circuito_participants").update({ display_name: displayName }).eq("id", p.id).select("id"), "Actualizando nombres")
  }

  // Nombre de las parejas del Final Master (copia: "J1 / J2" o "J1 / A confirmar").
  const fmAffected = await must<Array<{ id: string; name: string; player_id: string | null; player_2_id: string | null }>>(
    db.from("mid_master_participants").select("id, name, player_id, player_2_id").or(`player_id.eq.${keepId},player_2_id.eq.${keepId}`),
    "Leyendo inscripciones del Final Master",
  )
  const fmIds = [...new Set(fmAffected.flatMap((p) => [p.player_id, p.player_2_id]).filter((id): id is string => !!id))]
  const fmPlayers = fmIds.length
    ? await must<Array<{ id: string; display_name: string }>>(db.from("players").select("id, display_name").in("id", fmIds), "Leyendo jugadores")
    : []
  for (const p of fmAffected) {
    if (!p.player_id) continue
    const n1 = fmPlayers.find((x) => x.id === p.player_id)?.display_name ?? "?"
    const n2 = p.player_2_id ? fmPlayers.find((x) => x.id === p.player_2_id)?.display_name ?? "?" : null
    // Single: nombre solo. Dobles (con o sin compañero): pairName (las pendientes llevan " / " en el nombre).
    const isPair = !!p.player_2_id || p.name.includes(" / ")
    await must(
      db.from("mid_master_participants").update({ name: isPair ? pairName(n1, n2) : n1 }).eq("id", p.id).select("id"),
      "Actualizando nombres del Final Master",
    )
  }

  return summary
}
