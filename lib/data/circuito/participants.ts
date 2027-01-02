import { createPublicClient } from "@/lib/supabase/public"
import { createAdminClient } from "@/lib/supabase/admin"
import type { Database } from "@/lib/supabase/types"
import { findSimilarPlayers, SimilarPlayersError } from "@/lib/players/similarNames"
import { mergePlayers } from "@/lib/players/mergePlayers"
import { fetchAllRows } from "@/lib/data/fetchAll"
import { fetchActivePlayers } from "@/lib/players/fetchActivePlayers"
import { recalculateAndPersistCircuitRanking } from "./ranking"
import type { SeedChoice } from "@/lib/circuito/drawSeeding"
import { assertBracketResettable, regenerateCircuitoBracket } from "./bracket"
import { prepareDrawSeeding } from "./drawSeeding"
import { pairDisplayName } from "@/lib/circuito/pairDisplayName"
import { entryName } from "@/lib/players/entryName"
import { assertUuids } from "@/lib/uuid"
import { isToConfirmParticipant, TO_CONFIRM_NAME } from "@/lib/circuito/toConfirm"
import { assertConfirmingKeepsSchedules, refreshRepechajeStructure } from "./matches"
import type { CircuitoParticipantRow } from "./types"

type PlayerRow = Database["public"]["Tables"]["players"]["Row"]

export interface SelectablePlayer {
  id: string
  displayName: string
}

// players es la tabla compartida con Liga (único dato compartido intencional
// entre módulos, ADR-002) — se necesita para vincular cada circuito_participant
// a un jugador real: el ranking (circuito_ranking_points) es por player_id.
export async function getPlayersForSelect(): Promise<SelectablePlayer[]> {
  const supabase = createPublicClient()
  const { data, error } = await fetchAllRows<PlayerRow>((from, to) =>
    supabase.from("players").select("*").eq("active", true).order("display_name").order("id").range(from, to),
  )

  if (error || !data) return []
  return data.map((p) => ({ id: p.id, displayName: p.display_name }))
}

// Las fichas activas, todas: para sugerir a quién vincular una inscripción. A
// diferencia de getPlayersForSelect, una falla se lanza (sin las fichas se crearían
// repetidas).
export async function getAllActivePlayers(): Promise<SelectablePlayer[]> {
  // Solo cambia la clave con la que lee: players es de lectura pública.
  const players = await fetchActivePlayers(createPublicClient() as unknown as ReturnType<typeof createAdminClient>)
  return players
    .map((p) => ({ id: p.id, displayName: p.display_name }))
    .sort((a, b) => a.displayName.localeCompare(b.displayName, "es"))
}

// Alta rápida de un jugador que todavía no existe en `players` desde el panel
// de inscripción. Con un solo texto: la primera palabra es el nombre y el resto
// el apellido; display_name queda tal cual se escribió.
export async function createPlayerByName(fullName: string, force = false): Promise<SelectablePlayer> {
  const displayName = fullName.trim().replace(/\s+/g, " ")
  if (!displayName) throw new Error("Escribí el nombre del jugador.")

  const supabase = createAdminClient()

  // Mismo nombre en otro orden, con otros acentos o con un error de tipeo:
  // se pregunta antes de crear una ficha repetida (partiría los puntos del
  // ranking de la misma persona en dos).
  if (!force) {
    const all = await fetchActivePlayers(supabase)
    const similar = findSimilarPlayers(
      all.map((p) => ({ id: p.id, displayName: p.display_name })),
      displayName,
    )
    if (similar.length > 0) {
      throw new SimilarPlayersError(similar.slice(0, 5).map((s) => ({ ...s.player, match: s.match })))
    }
  }

  const [firstName, ...rest] = displayName.split(" ")
  const { data, error } = await supabase
    .from("players")
    .insert({ first_name: firstName, last_name: rest.join(" "), display_name: displayName, active: true })
    .select("id, display_name")
    .single()
  if (error || !data) throw new Error(`Error al crear el jugador: ${error?.message ?? "sin datos"}`)
  return { id: data.id, displayName: data.display_name }
}

export async function getCircuitoParticipants(categoryId: string): Promise<CircuitoParticipantRow[]> {
  const supabase = createPublicClient()
  const { data, error } = await supabase
    .from("circuito_participants")
    .select("*")
    .eq("category_id", categoryId)
    .order("created_at")

  if (error || !data) return []
  return data
}

// Los inscriptos de varias categorías. Una falla se lanza: con una lista vacía el
// panel avisaría que faltan inscriptos cuando no los pudo leer.
export async function getParticipantsOfCategories(categoryIds: string[]): Promise<CircuitoParticipantRow[]> {
  if (categoryIds.length === 0) return []
  const { data, error } = await fetchAllRows<CircuitoParticipantRow>((from, to) =>
    createPublicClient()
      .from("circuito_participants")
      .select("*")
      .in("category_id", categoryIds)
      .order("id")
      .range(from, to),
  )
  if (error || !data) throw new Error("No se pudieron leer los inscriptos.")
  return data
}

// Nombre a mostrar de cada participante, por id. En dobles es solo la pareja de
// apellidos ("Michel / Toro", ver pairDisplayName); en single, el display_name
// completo tal cual. Es solo de presentación: no toca el display_name guardado. Una falla se
// lanza: sin las fichas, una pareja mal separada no se distingue de una correcta.
export async function getParticipantShownNames(
  participants: CircuitoParticipantRow[],
  categoryType: string,
): Promise<Record<string, string>> {
  if (categoryType !== "dobles") return Object.fromEntries(participants.map((p) => [p.id, p.display_name]))

  const playerIds = [...new Set(participants.flatMap((p) => [p.player_id, p.player_2_id]).filter((id): id is string => !!id))]
  const byId = new Map<string, string>()
  if (playerIds.length > 0) {
    const supabase = createPublicClient()
    const { data, error } = await supabase.from("players").select("*").in("id", playerIds)
    if (error || !data) throw new Error(`No se pudieron leer los nombres de las parejas (${error?.code || "sin datos"}).`)
    for (const pl of data as PlayerRow[]) byId.set(pl.id, pl.display_name)
  }
  return Object.fromEntries(
    participants.map((p) => [
      p.id,
      pairDisplayName({
        displayName: p.display_name,
        player1Name: p.player_id ? byId.get(p.player_id) : null,
        player2Name: p.player_2_id ? byId.get(p.player_2_id) : null,
      }),
    ]),
  )
}

// El participante se vincula a un jugador real de `players` — el ranking
// (circuito_ranking_points) se calcula por player_id, así que un
// circuito_participant sin jugador vinculado nunca puede sumar puntos.
// display_name se deriva automáticamente del/los jugador/es (queda como
// campo propio solo para poder sobrescribirlo en el import de Challonge,
// Sprint C7, cuando todavía no hay un player_id que matchee).
// Con el cuadro armado, un empate sin resolver entre preclasificados lanza
// SeedTieError sin inscribir a nadie; `seedChoices` es lo que eligió el organizador.
export async function addCircuitoParticipant(input: {
  categoryId: string
  playerId: string
  player2Id?: string | null
  seed?: number | null
  seedChoices?: SeedChoice[]
  confirmedLoss?: boolean // ya se avisó que se borran días y horas cargados
}): Promise<CircuitoParticipantRow> {
  const supabase = createAdminClient()

  // Con el cuadro ya armado (y sin resultados) se rehace el sorteo después de
  // inscribir; con resultados cargados no se puede.
  const hadBracket = await assertBracketResettable(supabase, input.categoryId, input.confirmedLoss === true)

  const playerIds = input.player2Id ? [input.playerId, input.player2Id] : [input.playerId]

  const { data: inscribed } = await supabase
    .from("circuito_participants")
    .select("player_id, player_2_id")
    .eq("category_id", input.categoryId)
  const alreadyIn = (inscribed ?? []).some(
    (p) => playerIds.includes(p.player_id ?? "") || playerIds.includes(p.player_2_id ?? ""),
  )
  if (alreadyIn) throw new Error("Ese jugador ya está inscripto en esta categoría.")
  const { data: players, error: playersError } = await supabase
    .from("players")
    .select("id, display_name")
    .in("id", playerIds)
  if (playersError || !players?.length) throw new Error("No se encontró el jugador seleccionado.")

  const nameOf = (id: string) => players.find((p) => p.id === id)?.display_name ?? "?"
  const displayName = input.player2Id
    ? `${nameOf(input.playerId)} / ${nameOf(input.player2Id)}`
    : nameOf(input.playerId)

  const seeding = hadBracket
    ? await prepareDrawSeeding(supabase, input.categoryId, {
        redraw: true,
        adding: { playerId: input.playerId, player2Id: input.player2Id ?? null, name: displayName },
        choices: input.seedChoices,
      })
    : null

  const { data, error } = await supabase
    .from("circuito_participants")
    .insert({
      category_id: input.categoryId,
      display_name: displayName,
      player_id: input.playerId,
      player_2_id: input.player2Id ?? null,
      seed: input.seed ?? null,
    })
    .select("*")
    .single()

  if (error || !data) throw new Error(`Error al agregar participante: ${error?.message ?? "sin datos"}`)
  if (hadBracket) await regenerateCircuitoBracket(input.categoryId, seeding)
  return data
}

// Reserva un lugar para alguien que todavía no se sabe quién es. Cuenta como
// inscripto para armar el cuadro, pero no tiene jugador: no suma puntos de
// ranking. Después se confirma (confirmCircuitoParticipant) o, si no aparece,
// se le da el partido por ganado al rival (giveWinOverToConfirm).
export async function addCircuitoToConfirmParticipant(
  categoryId: string,
  seedChoices?: SeedChoice[],
  confirmedLoss = false,
): Promise<CircuitoParticipantRow> {
  const supabase = createAdminClient()
  const hadBracket = await assertBracketResettable(supabase, categoryId, confirmedLoss)
  const seeding = hadBracket
    ? await prepareDrawSeeding(supabase, categoryId, {
        redraw: true,
        adding: { playerId: null, player2Id: null, name: TO_CONFIRM_NAME },
        choices: seedChoices,
      })
    : null

  const { data, error } = await supabase
    .from("circuito_participants")
    .insert({ category_id: categoryId, display_name: TO_CONFIRM_NAME, player_id: null, player_2_id: null, seed: null })
    .select("*")
    .single()
  if (error || !data) throw new Error(`Error al agregar el lugar a confirmar: ${error?.message ?? "sin datos"}`)
  if (hadBracket) await regenerateCircuitoBracket(categoryId, seeding)
  return data
}

// Completa un lugar "A confirmar" con el jugador (o la pareja) real. Se puede
// con el cuadro armado y con resultados cargados: no se vuelve a sortear, el
// lugar en el cuadro queda como estaba (y sin cabeza de serie).
export async function confirmCircuitoParticipant(input: {
  participantId: string
  playerId: string
  player2Id?: string | null
  confirmedLoss?: boolean
}): Promise<void> {
  const supabase = createAdminClient()
  const { data: participant } = await supabase
    .from("circuito_participants")
    .select("*")
    .eq("id", input.participantId)
    .maybeSingle()
  if (!participant) throw new Error("No se encontró el participante.")
  if (!isToConfirmParticipant(participant)) throw new Error("Este participante ya está confirmado.")

  const { data: category } = await supabase
    .from("circuito_categories")
    .select("type")
    .eq("id", participant.category_id)
    .maybeSingle()
  if (!category) throw new Error("No se encontró la categoría.")
  const isDobles = category.type === "dobles"
  if (isDobles && (!input.player2Id || input.player2Id === input.playerId)) {
    throw new Error("Elegí a los dos jugadores de la pareja.")
  }
  const playerIds = isDobles ? [input.playerId, input.player2Id!] : [input.playerId]

  const { data: inscribed } = await supabase
    .from("circuito_participants")
    .select("player_id, player_2_id")
    .eq("category_id", participant.category_id)
  const alreadyIn = (inscribed ?? []).some(
    (p) => playerIds.includes(p.player_id ?? "") || playerIds.includes(p.player_2_id ?? ""),
  )
  if (alreadyIn) throw new Error("Ese jugador ya está inscripto en esta categoría.")

  const { data: players, error: playersError } = await supabase.from("players").select("id, display_name").in("id", playerIds)
  if (playersError || players?.length !== playerIds.length) throw new Error("No se encontró el jugador seleccionado.")
  const nameOf = (id: string) => players.find((p) => p.id === id)?.display_name ?? "?"

  // Con un jugador real puede cambiar la forma del repechaje: se avisa antes de escribir.
  if (!input.confirmedLoss) await assertConfirmingKeepsSchedules(participant.category_id, input.participantId)

  const { error } = await supabase
    .from("circuito_participants")
    .update({
      player_id: playerIds[0],
      player_2_id: playerIds[1] ?? null,
      display_name: playerIds.map(nameOf).join(" / "),
    })
    .eq("id", input.participantId)
  if (error) throw new Error(`Error al confirmar el jugador: ${error.message}`)

  // Si ya tenía un partido dado por perdido, ahora es un jugador real: le
  // corresponden su lugar en el repechaje y sus puntos.
  const repechaje = await refreshRepechajeStructure(participant.category_id, true)
  await recalculateAndPersistCircuitRanking(participant.category_id)
  // Ninguna página lo corrige después al abrirse: si falló, hay que decirlo.
  if (repechaje.failed) {
    throw new Error(`El jugador quedó confirmado. ${repechaje.message} Tocá «Actualizar repechaje» para reintentar.`)
  }
}

export async function removeCircuitoParticipant(
  participantId: string,
  seedChoices?: SeedChoice[],
  confirmedLoss = false,
): Promise<void> {
  const supabase = createAdminClient()
  const { data: participant } = await supabase
    .from("circuito_participants")
    .select("category_id")
    .eq("id", participantId)
    .maybeSingle()
  if (!participant) throw new Error("No se encontró el participante.")

  const hadBracket = await assertBracketResettable(supabase, participant.category_id, confirmedLoss)
  const seeding = hadBracket
    ? await prepareDrawSeeding(supabase, participant.category_id, {
        redraw: true,
        removingId: participantId,
        choices: seedChoices,
      })
    : null
  // Hay que soltar el cuadro antes: los partidos referencian al participante.
  if (hadBracket) {
    const { error: matchesError } = await supabase.from("circuito_matches").delete().eq("category_id", participant.category_id)
    if (matchesError) throw new Error(`Error al rehacer el cuadro: ${matchesError.message}`)
  }
  const { error } = await supabase.from("circuito_participants").delete().eq("id", participantId)
  if (error) throw new Error(`Error al borrar participante: ${error.message}`)
  if (hadBracket) await regenerateCircuitoBracket(participant.category_id, seeding)
}

function splitName(fullName: string): { displayName: string; firstName: string; lastName: string } {
  const displayName = fullName.trim().replace(/\s+/g, " ")
  const [firstName, ...rest] = displayName.split(" ")
  return { displayName, firstName, lastName: rest.join(" ") }
}

// Corrige un error de tipeo en el nombre de una inscripción ya hecha (con el
// cuadro armado o no). `names` va en el orden del participante: jugador 1 y,
// en dobles, jugador 2; solo los que tienen ficha. Se corrige el JUGADOR (tabla compartida con Liga, así
// queda bien en todos lados) y se recalcula el nombre de cada inscripción
// donde aparece. Los participantes importados sin jugador vinculado
// (Challonge) solo tienen el texto: se edita ese.
export async function renameCircuitoParticipant(participantId: string, names: string[], force = false): Promise<void> {
  const supabase = createAdminClient()
  const { data: participant, error } = await supabase
    .from("circuito_participants")
    .select("*")
    .eq("id", participantId)
    .maybeSingle()
  if (error || !participant) throw new Error("No se encontró el participante.")
  if (isToConfirmParticipant(participant)) {
    throw new Error("Este lugar está «A confirmar»: usá «Confirmar jugador» para elegir quién es.")
  }

  const slots = [participant.player_id, participant.player_2_id].flatMap((id, slot) => (id ? [{ id, slot }] : []))
  const playerIds = slots.map((s) => s.id)

  if (playerIds.length === 0) {
    const { displayName } = splitName(names[0] ?? "")
    if (!displayName) throw new Error("Escribí el nombre.")
    const { error: updateError } = await supabase
      .from("circuito_participants")
      .update({ display_name: displayName })
      .eq("id", participantId)
    if (updateError) throw new Error(`Error al guardar el nombre: ${updateError.message}`)
    return
  }

  if (names.length < playerIds.length || names.slice(0, playerIds.length).some((n) => !n.trim())) {
    throw new Error("Completá el nombre de todos los jugadores.")
  }

  const allPlayers = await fetchActivePlayers(supabase)
  const everyone = allPlayers.map((p) => ({ id: p.id, displayName: p.display_name }))

  if (!force) {
    // Un nombre igual o parecido al de OTRO jugador: se pregunta antes de guardar.
    for (const [i, playerId] of playerIds.entries()) {
      const { displayName } = splitName(names[i])
      const similar = findSimilarPlayers(everyone, displayName, playerId).filter((s) => !playerIds.includes(s.player.id))
      if (similar.length > 0) {
        throw new SimilarPlayersError(similar.slice(0, 5).map((s) => ({ ...s.player, match: s.match, slot: slots[i].slot })))
      }
    }
  }

  for (const [i, playerId] of playerIds.entries()) {
    const { displayName, firstName, lastName } = splitName(names[i])
    const { error: playerError } = await supabase
      .from("players")
      .update({ display_name: displayName, first_name: firstName, last_name: lastName })
      .eq("id", playerId)
    if (playerError) throw new Error(`Error al guardar el nombre: ${playerError.message}`)
  }

  // Recalcula el nombre de toda inscripción (de cualquier torneo) que incluya
  // a estos jugadores.
  assertUuids("renameCircuitoParticipant", ...playerIds) // se interpolan en el filtro .or()
  const idList = playerIds.join(",")
  const { data: affected, error: affectedError } = await supabase
    .from("circuito_participants")
    .select("id, display_name, player_id, player_2_id")
    .or(`player_id.in.(${idList}),player_2_id.in.(${idList})`)
  if (affectedError) throw new Error(`Error al actualizar las inscripciones: ${affectedError.message}`)

  const allIds = [...new Set((affected ?? []).flatMap((p) => [p.player_id, p.player_2_id]).filter((id): id is string => !!id))]
  const { data: players } = await supabase.from("players").select("id, display_name").in("id", allIds)
  const nameOf = (id: string | null) => id && (players?.find((p) => p.id === id)?.display_name ?? "?")

  for (const p of affected ?? []) {
    const displayName = entryName(p.display_name, nameOf(p.player_id), nameOf(p.player_2_id))
    if (!displayName) continue
    await supabase.from("circuito_participants").update({ display_name: displayName }).eq("id", p.id)
  }
}

// "Es la misma persona": en vez de renombrar a un jugador que ya existe con
// ese nombre, la inscripción pasa a usar la ficha existente (`keepPlayerId`).
// Se unifican las dos fichas (puntos, inscripciones y equipos de todos los
// torneos pasan a la que queda; la repetida se desactiva). `slot` es el jugador
// de la inscripción que se corrige: 0 = jugador 1, 1 = jugador 2 (dobles).
//
// El ranking no se recalcula: mergePlayers ya pasa los puntos guardados, y no
// cambia ningún resultado. Recalcular pisaría los puntos de los demás en los
// cuadros importados, que no siempre salen de los partidos cargados.
export async function mergeParticipantIntoExistingPlayer(
  participantId: string,
  slot: number,
  keepPlayerId: string,
): Promise<void> {
  const supabase = createAdminClient()
  const { data: participant } = await supabase
    .from("circuito_participants")
    .select("*")
    .eq("id", participantId)
    .maybeSingle()
  if (!participant) throw new Error("No se encontró el participante.")

  const dropId = slot === 1 ? participant.player_2_id : participant.player_id
  if (!dropId) throw new Error("Esta inscripción no tiene un jugador vinculado para unificar.")
  if (dropId === keepPlayerId) throw new Error("Ya es esa jugadora.")

  const { data: keeper } = await supabase.from("players").select("id").eq("id", keepPlayerId).maybeSingle()
  if (!keeper) throw new Error("No se encontró la jugadora elegida.")

  // Si ya está inscripta en esta categoría, quedaría dos veces: hay que quitar
  // una de las dos inscripciones a mano.
  const { data: inCategory } = await supabase
    .from("circuito_participants")
    .select("id, player_id, player_2_id")
    .eq("category_id", participant.category_id)
  const alreadyIn = (inCategory ?? []).some(
    (p) => p.id !== participantId && (p.player_id === keepPlayerId || p.player_2_id === keepPlayerId),
  )
  if (alreadyIn || participant.player_id === keepPlayerId || participant.player_2_id === keepPlayerId) {
    throw new Error("Esa jugadora ya está inscripta en esta categoría: quitá una de las dos inscripciones.")
  }

  // Categorías donde figura la ficha repetida.
  assertUuids("mergeParticipantIntoExistingPlayer", dropId, keepPlayerId) // se interpolan en el filtro .or()
  const { data: affected } = await supabase
    .from("circuito_participants")
    .select("category_id")
    .or(`player_id.eq.${dropId},player_2_id.eq.${dropId}`)
  const categoryIds = [...new Set((affected ?? []).map((p) => p.category_id))]

  // La unificación mueve TODAS las inscripciones de la ficha repetida, no solo
  // esta. Si en algún otro torneo de single las dos fichas jugaron la misma
  // categoría, son dos personas distintas (nadie se anota dos veces): unificar
  // dejaría a una figurando dos veces en ese cuadro y con los puntos de la otra.
  const { data: keeperRows, error: keeperError } = await supabase
    .from("circuito_participants")
    .select("category_id")
    .or(`player_id.eq.${keepPlayerId},player_2_id.eq.${keepPlayerId}`)
  if (keeperError) throw new Error(`Error al revisar las inscripciones: ${keeperError.message}`)
  const keeperCategoryIds = new Set((keeperRows ?? []).map((r) => r.category_id))
  for (const categoryId of categoryIds.filter((id) => keeperCategoryIds.has(id))) {
    const { data: shared } = await supabase
      .from("circuito_categories")
      .select("name, type, circuito_editions(name)")
      .eq("id", categoryId)
      .maybeSingle()
    if (shared?.type !== "single") continue
    const editionName = (shared as unknown as { circuito_editions: { name: string } | null }).circuito_editions?.name
    throw new Error(
      `No son la misma persona: las dos fichas están inscriptas en ${editionName ?? "otro torneo"} — ${shared.name}. Si es otra persona, elegí «guardar igual».`,
    )
  }

  await mergePlayers(supabase, keepPlayerId, dropId)
}
