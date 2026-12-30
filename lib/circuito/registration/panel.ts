// Modelo del panel de inscripciones de un torneo mensual: junta los envíos con los
// inscriptos, las fichas y los avisos. Solo para el panel: incluye el número de
// contacto. Los avisos (repetida, ascenso) nunca bloquean.

import type { NamedPlayer } from "@/lib/players/similarNames"
import { categoryFullName } from "../tournamentLanding"
import { findDuplicatePairs } from "./duplicatePairs"
import { findDuplicateSingles } from "./duplicateSingles"
import { playersToPromote, type MonthlyTitles } from "./promotion"
import { NO_SUGGESTIONS, suggestPlayers, type PlayerSuggestions } from "./suggestPlayers"
import type { RegistrationStatus } from "./types"

interface RegistrationInput {
  id: string
  playerName: string
  contactPhone: string
  createdAt: string
  entries: readonly {
    id: string
    categoryId: string
    partnerName: string | null
    status: RegistrationStatus
    paid: boolean
    participantId?: string | null
  }[]
}

interface CategoryInput {
  id: string
  name: string
  slug: string
  type: "single" | "dobles"
  draw_size: number | null
}

interface ParticipantInput {
  id: string
  category_id: string
  player_id: string | null
  player_2_id: string | null
  display_name: string
}

export interface PanelCategory {
  id: string
  slug: string
  name: string // "Single Caballeros Segunda"
  isDoubles: boolean
  hasBracket: boolean // ya sorteada: confirmar rehace el sorteo
  participants: number // todos los inscriptos, también los cargados a mano
  promotionIds: string[] // fichas con los títulos del aviso de ascenso
}

export interface PanelEntry {
  id: string
  registrationId: string
  categoryId: string
  names: string // "Salas Martín" o "Salas Martín / Rivas Juan", como los escribieron
  partnerName: string | null
  partnerSuggestions: PlayerSuggestions
  status: RegistrationStatus
  paid: boolean
  duplicates: string[] // las otras inscripciones que parecen la misma
  participantName: string | null // el inscripto que quedó al confirmar
  // Confirmada, pero sin vínculo con un inscripto: lo quitaron, se confirmó antes de
  // la migración 031 o no se pudo guardar.
  participantMissing: boolean
  promoted: string[] // fichas ya vinculadas con aviso de ascenso
}

export interface PanelRegistration {
  id: string
  playerName: string
  contactPhone: string
  createdAt: string
  suggestions: PlayerSuggestions
  entries: PanelEntry[] // en el orden de las categorías del torneo
}

export interface RegistrationsPanelModel {
  categories: PanelCategory[]
  registrations: PanelRegistration[]
  counts: Record<RegistrationStatus, number>
}

const namesOf = (playerName: string, partnerName: string | null) =>
  partnerName ? `${playerName} / ${partnerName}` : playerName

export function buildRegistrationsPanel({
  registrations,
  categories,
  participants,
  players,
  titles,
}: {
  registrations: readonly RegistrationInput[]
  categories: readonly CategoryInput[]
  participants: readonly ParticipantInput[]
  players: NamedPlayer[]
  titles: MonthlyTitles
}): RegistrationsPanelModel {
  const flat = registrations.flatMap((r) => r.entries.map((e) => ({ ...e, playerName: r.playerName })))
  const namesById = new Map(flat.map((e) => [e.id, namesOf(e.playerName, e.partnerName)]))
  const duplicates = new Map([...findDuplicatePairs(flat), ...findDuplicateSingles(flat)])
  const participantById = new Map(participants.map((p) => [p.id, p]))
  const playerNames = new Map(players.map((p) => [p.id, p.displayName]))
  const order = new Map(categories.map((c, i) => [c.id, i]))
  const slugOf = new Map(categories.map((c) => [c.id, c.slug]))

  const suggested = new Map<string, PlayerSuggestions>()
  const suggest = (name: string) => {
    const known = suggested.get(name) ?? suggestPlayers(players, name)
    suggested.set(name, known)
    return known
  }

  const counts: Record<RegistrationStatus, number> = { pending: 0, confirmed: 0, rejected: 0 }
  for (const entry of flat) counts[entry.status]++

  return {
    categories: categories.map((c) => ({
      id: c.id,
      slug: c.slug,
      name: categoryFullName(c),
      isDoubles: c.type === "dobles",
      hasBracket: c.draw_size !== null,
      participants: participants.filter((p) => p.category_id === c.id).length,
      promotionIds: playersToPromote(titles, c.slug, [...(titles.get(c.slug)?.keys() ?? [])]),
    })),
    registrations: registrations.map((r) => {
      const pending = r.entries.some((e) => e.status === "pending")
      return {
        id: r.id,
        playerName: r.playerName,
        contactPhone: r.contactPhone,
        createdAt: r.createdAt,
        suggestions: pending ? suggest(r.playerName) : NO_SUGGESTIONS,
        entries: r.entries
          .toSorted((a, b) => (order.get(a.categoryId) ?? Infinity) - (order.get(b.categoryId) ?? Infinity))
          .map((e) => {
            const participant = e.participantId ? participantById.get(e.participantId) : undefined
            const promoted = participant
              ? playersToPromote(titles, slugOf.get(e.categoryId) ?? "", [participant.player_id, participant.player_2_id])
              : []
            return {
              id: e.id,
              registrationId: r.id,
              categoryId: e.categoryId,
              names: namesOf(r.playerName, e.partnerName),
              partnerName: e.partnerName,
              partnerSuggestions: e.status === "pending" && e.partnerName ? suggest(e.partnerName) : NO_SUGGESTIONS,
              status: e.status,
              paid: e.paid,
              duplicates: (duplicates.get(e.id) ?? []).map((id) => namesById.get(id)!),
              participantName: participant?.display_name ?? null,
              // undefined: falta la migración 031 y no se sabe.
              participantMissing: e.status === "confirmed" && e.participantId === null,
              promoted: promoted.map((id) => playerNames.get(id) ?? participant!.display_name),
            }
          }),
      }
    }),
    counts,
  }
}
