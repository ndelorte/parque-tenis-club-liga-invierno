// Cara a cara entre dos jugadores (J3) y el buscador que lleva a él. Puro. Reglas en
// product/reglas-perfil-jugador.md; lo provisorio, en OQ-91.

import { plural } from "@/lib/circuito/tournamentLanding"
import { caraACara } from "@/lib/players/history/stats"
import type { Partido } from "@/lib/players/history/types"
import { normalizeForSearch, searchPlayers } from "@/lib/players/searchPlayers"
import { headToHeadPath, type ProfileDirectory, type ProfileName } from "./links"
import { categoryOf, dateText, nameOf, partnerOf, recordRows, roundText, setsOf, tournamentText, type RecordRow } from "./view"

export interface Contender {
  id: string
  slug: string
  display_name: string
  first_name: string
  last_name: string
}

export interface MeetingRow {
  id: string
  won: boolean // visto desde el primer jugador
  label: string // "Salas ganó"
  tournament: string
  people: string | null // "con Acosta Bruno contra Rivas Juan y Monje Leonel"
  sets: string[]
  retired: boolean
  where: string // "Single Caballeros Segunda · Octavos · Sáb 6 mar 2027"
}

export interface HeadToHead {
  total: RecordRow
  split: RecordRow[] // single y dobles
  summary: string
  last: string | null // "Marzo 2027"; null: nunca se cruzaron
  meetings: MeetingRow[] // del más nuevo al más viejo
}

/** `partidos` es el historial del primero: alcanza con el de uno de los dos. */
export function headToHead(partidos: readonly Partido[], player: Contender, rival: Contender, directory: ProfileDirectory): HeadToHead {
  const { partidos: meetings } = caraACara(partidos, rival.id)
  const [total, ...split] = recordRows(meetings)
  const short = shortName(player, rival)
  return {
    total,
    split,
    summary: summaryText(total, player.display_name, rival.display_name),
    last: meetings.length > 0 ? monthText(meetings[0]) : null,
    meetings: meetings.map((p) => ({
      id: p.id,
      won: p.resultado === "ganado",
      label: `${short} ${p.resultado === "ganado" ? "ganó" : "perdió"}`,
      tournament: tournamentText(p),
      people: p.modalidad === "dobles" ? peopleText(p, player, rival, directory) : null,
      sets: setsOf(p),
      retired: !!p.conRetiro,
      where: [categoryOf(p), roundText(p), dateText(p.fecha)].filter(Boolean).join(" · "),
    })),
  }
}

// El apellido; si es el mismo, o uno contiene al otro ("García" y "García López"), el nombre. Y si
// con el nombre pasa igual, los dos.
function shortName(player: Contender, rival: Contender): string {
  const same = (key: "last_name" | "first_name") => {
    const [own, other] = [player, rival].map((p) => ` ${normalizeForSearch(p[key])} `)
    return own.includes(other) || other.includes(own)
  }
  const short = !same("last_name") ? player.last_name : !same("first_name") ? player.first_name : ""
  return short.trim() || player.display_name
}

/** Nombra al que ganó más, sea cual sea el primero. */
function summaryText({ won, lost }: RecordRow, player: string, rival: string): string {
  const count = won + lost
  if (count === 0) return "Todavía no se cruzaron."
  if (won === lost) return `Están iguales: ${plural(won, "cruce ganado", "cruces ganados")} cada uno.`
  const leader = won > lost ? player : rival
  if (count === 1) return `${leader} ganó el único cruce.`
  const most = Math.max(won, lost)
  return most === count ? `${leader} ganó los ${count} cruces.` : `${leader} ganó ${most} de los ${count} cruces.`
}

// Mes y año, también cuando se sabe el día. Si solo se sabe el año, el año.
const monthText = ({ fecha }: Partido) =>
  fecha.precision === "anio" ? fecha.valor : dateText({ valor: fecha.valor.slice(0, 7), precision: "mes" })

// El rival va primero y después su compañero.
function peopleText(p: Partido, player: Contender, rival: Contender, directory: ProfileDirectory): string {
  const partner = partnerOf(p, player.id)
  const rivals = [...p.ladoRival].sort((a, b) => Number(b.playerId === rival.id) - Number(a.playerId === rival.id))
  return `${partner ? `con ${nameOf(partner, directory)} ` : ""}contra ${rivals.map((j) => nameOf(j, directory)).join(" y ")}`
}

/** Las dos direcciones andan; en los metadatos la principal es siempre la misma. */
export function canonicalHeadToHead(slug: string, rivalSlug: string): string {
  return slug < rivalSlug ? headToHeadPath(slug, rivalSlug) : headToHeadPath(rivalSlug, slug)
}

// ── Buscador ─────────────────────────────────────────────────────────────────

export const RIVALS_LISTED = 20

/** Lo escrito en el buscador. Una coma, como en "Pérez, Juan", no es parte del nombre. */
export const parseRivalQuery = (value: string | string[] | undefined) =>
  typeof value === "string" ? value.replace(/,/g, " ").replace(/\s+/g, " ").trim() : ""

export interface RivalSearch {
  found: ProfileName[]
  more: boolean // hay más de los que se muestran
}

/** Por apellido o nombre, sin distinguir mayúsculas ni tildes. */
export function searchRivals(profiles: readonly ProfileName[], query: string): RivalSearch {
  const found = searchPlayers(profiles.map(({ slug, name }) => ({ slug, name, displayName: name })), query, RIVALS_LISTED + 1)
  return { found: found.slice(0, RIVALS_LISTED).map(({ slug, name }) => ({ slug, name })), more: found.length > RIVALS_LISTED }
}
