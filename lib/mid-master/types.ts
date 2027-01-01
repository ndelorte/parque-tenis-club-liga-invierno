import type { EntrantProfiles } from "@/lib/players/profiles/links"

export type MatchStatus = "pending" | "scheduled" | "played" | "walkover"
export type CategoryType = "singles" | "doubles"

export interface MmParticipant {
  id: string
  displayName: string
  // Puesto con el que entró al sorteo; ausente si la base no lo tiene.
  seed?: number
  profiles?: EntrantProfiles
}

export interface MmMatch {
  id: string
  participantAId: string
  participantBId: string
  status: MatchStatus
  scheduledDate?: string
  scheduledTime?: string
  // Sede del partido; ausente: la de siempre (venueOf, lib/circuito/venues.ts).
  venueId?: string
  score?: string
  winnerId?: string
  isWalkover?: boolean
}

export interface MmStandingsRow {
  participantId: string
  position: number
  played: number
  won: number
  lost: number
  setsWon: number
  setsLost: number
  setsDiff: number
  gamesWon: number
  gamesLost: number
  gamesDiff: number
  advances: boolean
}

export interface MmZone {
  id: string
  name: "Zona A" | "Zona B"
  participants: MmParticipant[]
  matches: MmMatch[]
  standings: MmStandingsRow[]
  // Desde 2027: empatados en el primero o el segundo que esperan al organizador (S5).
  pendingTie?: string[]
  // Desde 2027: entre quiénes no se sabe el primero o el segundo, por un marcador que no
  // se puede contar.
  pendingScore?: string[]
}

export interface MmKnockoutMatch {
  id: string
  phase: "semifinal" | "final"
  label: string
  participantAId?: string
  participantBId?: string
  participantALabel: string
  participantBLabel: string
  status: MatchStatus
  scheduledDate?: string
  scheduledTime?: string
  // Sede del partido; ausente: la de siempre (venueOf, lib/circuito/venues.ts).
  venueId?: string
  score?: string
  winnerId?: string
  isWalkover?: boolean
}

export interface MmKnockout {
  semifinal1: MmKnockoutMatch
  semifinal2: MmKnockoutMatch
  final: MmKnockoutMatch
}

export interface MmCategory {
  id: string
  slug: string
  name: string
  shortName: string
  type: CategoryType
  zoneSize: 3 | 4
  zones: [MmZone, MmZone]
  knockout: MmKnockout
}

export interface MmEdition {
  id: string
  slug: string
  name: string
  year: number
  status: "upcoming" | "active" | "finished"
  categories: MmCategory[]
}

export function lookupParticipant(
  zones: [MmZone, MmZone],
  id: string,
): MmParticipant | undefined {
  return [...zones[0].participants, ...zones[1].participants].find(
    (p) => p.id === id,
  )
}
