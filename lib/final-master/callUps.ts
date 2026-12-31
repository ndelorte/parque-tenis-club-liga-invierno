// A quiénes se convoca a un Master desde 2027: los 8 primeros de la Carrera. En dobles
// cada uno elige su pareja; si los dos de una pareja están entre los convocados ocupan un
// solo lugar y se convoca al siguiente de la Carrera, hasta completar 8 parejas (S9). Un
// empate total en el corte lo define el organizador.

import type { AnnualRankingEntry } from "@/lib/circuito/buildAnnualRanking"
import { MASTER_QUALIFIERS, sameLevel } from "@/lib/circuito/masterQualifiers"

/** Una pareja cargada en el panel; el compañero puede estar "A confirmar". */
export type LoadedPair = readonly [string, string | null]

export interface CallUp {
  playerId: string
  name: string
  points: number
  position: number // puesto en la Carrera; los empatados lo comparten
  partnerId: string | null // su pareja, si también está convocada: ocupan un solo lugar
  loaded: boolean // ya está en una pareja (o, en single, entre los inscriptos)
}

export interface MasterCallUps {
  called: CallUp[]
  // Empatados que no entran todos en los lugares que quedan.
  tiedAtCut: CallUp[]
  freePlaces: number // cuántos lugares se disputan los empatados
}

export function masterCallUps(race: readonly AnnualRankingEntry[], pairs: readonly LoadedPair[]): MasterCallUps {
  const partnerOf = new Map<string, string | null>()
  for (const [a, b] of pairs) {
    partnerOf.set(a, b)
    if (b) partnerOf.set(b, a)
  }
  const placeOf = (id: string) => [id, partnerOf.get(id) ?? id].sort()[0] // la pareja ocupa un solo lugar
  const taken = new Set<string>()
  const called: Omit<CallUp, "partnerId">[] = []

  const finish = (tied: Omit<CallUp, "partnerId">[]): MasterCallUps => {
    const ids = new Set(called.map((c) => c.playerId))
    const withPartner = (c: Omit<CallUp, "partnerId">): CallUp => {
      const partner = partnerOf.get(c.playerId) ?? null
      return { ...c, partnerId: partner && ids.has(partner) ? partner : null }
    }
    return {
      called: called.map(withPartner),
      tiedAtCut: tied.map(withPartner),
      freePlaces: tied.length > 0 ? MASTER_QUALIFIERS - taken.size : 0,
    }
  }

  for (let i = 0; i < race.length && taken.size < MASTER_QUALIFIERS; ) {
    const level = race.slice(i).filter((e) => sameLevel(e, race[i]))
    const group = level.map((e) => ({
      playerId: e.playerId,
      name: e.playerName,
      points: e.points,
      position: i + 1,
      loaded: partnerOf.has(e.playerId),
    }))
    // Quien es pareja de un convocado no necesita otro lugar.
    const places = new Set(group.map((c) => placeOf(c.playerId)).filter((place) => !taken.has(place)))
    if (taken.size + places.size > MASTER_QUALIFIERS) {
      called.push(...group.filter((c) => taken.has(placeOf(c.playerId))))
      return finish(group.filter((c) => !taken.has(placeOf(c.playerId))))
    }
    for (const place of places) taken.add(place)
    called.push(...group)
    i += level.length
  }
  return finish([])
}
