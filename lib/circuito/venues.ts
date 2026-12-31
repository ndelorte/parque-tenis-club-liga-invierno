// Sedes de los partidos del Circuito (H1, migración 034). Única fuente para el panel,
// la web y las imágenes: la lista se lee con getVenues (lib/data/circuito/venues.ts) y
// la sede de un partido, con venueOf.

import { CLUB } from "@/lib/site"

export interface Venue {
  id: string
  name: string
  address: string
  mapUrl: string
}

/** Un partido sin sede cargada se juega acá, también los que se jugaron antes de la migración. */
export const DEFAULT_VENUE: Venue = {
  id: "parque-tenis",
  name: CLUB.shortName,
  address: CLUB.address,
  mapUrl: "https://maps.google.com/?cid=5082199979868569994",
}

/** La sede por defecto va primera, con los datos del club; las demás, en el orden de la base. */
export function venueList(stored: readonly Venue[]): Venue[] {
  return [DEFAULT_VENUE, ...stored.filter((v) => v.id !== DEFAULT_VENUE.id)]
}

/** Lanza si la sede no está en la lista: no se la muestra como si fuera Parque Tenis. */
export function venueOf(venues: readonly Venue[], venueId: string | null | undefined): Venue {
  if (!venueId) return DEFAULT_VENUE
  const venue = venues.find((v) => v.id === venueId)
  if (!venue) throw new Error(`La sede «${venueId}» de un partido no está en la lista.`)
  return venue
}

export interface VenueCount {
  venue: Venue
  matches: number
}

/** Cuántos partidos hay en cada sede (H4), también las que no tienen ninguno. */
export function countByVenue(venues: readonly Venue[], venueIds: readonly (string | null | undefined)[]): VenueCount[] {
  const counts = new Map(venues.map((v) => [v.id, 0]))
  for (const id of venueIds) {
    const venue = venueOf(venues, id)
    counts.set(venue.id, (counts.get(venue.id) ?? 0) + 1)
  }
  return venues.map((venue) => ({ venue, matches: counts.get(venue.id)! }))
}
