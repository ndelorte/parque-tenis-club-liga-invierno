// Perfil de jugador: del historial unificado (lib/players/history) a lo que muestra la página.
// Puro. Reglas en product/reglas-perfil-jugador.md; lo provisorio, en OQ-91.

import type { RankedCategory } from "@/lib/circuito/fixedCategories"
import { rankingHref } from "@/lib/circuito/rankingYear"
import { scoreFromWinnerSide } from "@/lib/circuito/scoreFromWinnerSide"
import { categoryFullName, lowerFirst } from "@/lib/circuito/tournamentLanding"
import { dateParts } from "@/lib/dates/dateOnly"
import { calcularPalmares, calcularRecord, filtrarPartidos, rivalesFrecuentes } from "@/lib/players/history/stats"
import type { Competencia, Contexto, Fecha, HistorialJugador, Jugador, Logro, Modalidad, Partido } from "@/lib/players/history/types"
import { normalizeScore } from "@/lib/tournament/parseScore"
import { headToHeadPath, profilePath, type ProfileDirectory } from "./links"

const RIVALS_SHOWN = 4

/** De quién es el historial. */
export interface ProfileOwner {
  id: string
  slug: string
}

// ── Filtros del historial, en la URL ─────────────────────────────────────────

export type ProfileCompetition = "circuito" | "master" | "liga" | "interparque"

export interface ProfileFilter {
  mod?: Modalidad
  comp?: ProfileCompetition
}

export type ProfileParams = Partial<Record<"mod" | "comp", string | string[]>>

const MODALITIES: [Modalidad | undefined, string][] = [[undefined, "Todo"], ["single", "Single"], ["dobles", "Dobles"]]
const COMPETITIONS: Record<ProfileCompetition, string> = { circuito: "Circuito", master: "Master", liga: "Liga", interparque: "Interparque" }

/** Un valor que no existe es como no filtrar. */
export function parseProfileFilter({ mod, comp }: ProfileParams): ProfileFilter {
  return {
    ...((mod === "single" || mod === "dobles") && { mod }),
    ...(typeof comp === "string" && Object.hasOwn(COMPETITIONS, comp) && { comp: comp as ProfileCompetition }),
  }
}

export function profileHref(slug: string, filter: ProfileFilter = {}): string {
  const query = new URLSearchParams(Object.entries(filter).filter(([, value]) => value)).toString()
  return query ? `${profilePath(slug)}?${query}` : profilePath(slug)
}

export interface FilterOption {
  label: string
  href: string
  current: boolean
}

/** Cada opción conserva lo elegido en el otro grupo. */
export function profileFilters(slug: string, filter: ProfileFilter): { modality: FilterOption[]; competition: FilterOption[] } {
  const option = (label: string, to: ProfileFilter): FilterOption => ({
    label,
    href: profileHref(slug, to),
    current: to.mod === filter.mod && to.comp === filter.comp,
  })
  return {
    modality: MODALITIES.map(([mod, label]) => option(label, { mod, comp: filter.comp })),
    competition: [
      option("Todas", { mod: filter.mod }),
      ...Object.entries(COMPETITIONS).map(([comp, label]) => option(label, { mod: filter.mod, comp: comp as ProfileCompetition })),
    ],
  }
}

// "Master" junta Mid Master y Final Master.
const competitionOf = (c: Competencia): ProfileCompetition => (c === "mid-master" || c === "final-master" ? "master" : c)

// ── Encabezado ───────────────────────────────────────────────────────────────

const monthOf = ({ fecha }: Pick<Contexto, "fecha">) => {
  const [year, month = "12"] = (fecha.orden ?? fecha.valor).split("-")
  return Number(year) * 12 + Number(month)
}

/**
 * En qué categorías juega: las del Circuito y los Master de sus últimos 12 meses con actividad, de
 * la más reciente a la más vieja. Si no jugó ninguna, las de la Liga (provisorio, OQ-91).
 */
export function playedCategories({ rondas }: HistorialJugador): string[] {
  const own = rondas.filter((r) => r.categoria && r.competencia !== "liga")
  const from = own.length > 0 ? own : rondas.filter((r) => r.categoria)
  const last = Math.max(0, ...from.map(monthOf))
  const recent = from.filter((r) => monthOf(r) > last - 12).sort((a, b) => monthOf(b) - monthOf(a))
  return [...new Set(recent.map(categoryOf))]
}

export interface RankingPlace {
  category: RankedCategory
  position: number
  points: number
}

/** Si figura en varias categorías, la de mejor puesto y, a igual puesto, la de más puntos (provisorio, OQ-91). */
export const bestPlace = (places: readonly RankingPlace[]): RankingPlace | undefined =>
  [...places].sort((a, b) => a.position - b.position || b.points - a.points)[0]

export function bestRankingPlace(places: readonly RankingPlace[], currentYear: number): { text: string; href: string } | null {
  const best = bestPlace(places)
  if (!best) return null
  return {
    text: `${best.position}.º en el Ranking de ${categoryFullName(best.category)}`,
    href: rankingHref("/circuito-del-parque/ranking", currentYear, currentYear, { categoria: best.category.slug }),
  }
}

// ── Textos comunes ───────────────────────────────────────────────────────────

export const categoryOf = ({ categoria, competencia, modalidad }: Pick<Contexto, "categoria" | "competencia" | "modalidad">) =>
  !categoria ? "" : competencia === "liga" ? categoria.nombre : categoryFullName({ name: categoria.nombre, type: modalidad })

// "Miami Open" + 2027. El nombre de una Liga ya puede traer el año.
export function tournamentOf({ torneo, competencia }: Pick<Contexto, "torneo" | "competencia">): { name: string; year: string } {
  const year = String(torneo.anio)
  if (competencia === "interparque") return { name: `Interparque, ${lowerFirst(torneo.nombre)}`, year }
  const name = torneo.nombre.trim()
  if (name.endsWith(` ${year}`)) return { name: name.slice(0, -year.length - 1), year }
  return { name, year: name.includes(year) ? "" : year }
}

/** "Miami Open 2027". El número de edición de Interparque ya dice cuál es: va sin el año. */
export function tournamentText(c: Pick<Contexto, "torneo" | "competencia">): string {
  const { name, year } = tournamentOf(c)
  return c.competencia === "interparque" ? name : `${name} ${year}`.trim()
}

export function dateText({ valor, precision }: Fecha): string {
  if (precision === "anio") return valor
  const { day, month, weekday, year } = dateParts(precision === "mes" ? `${valor}-01` : valor)
  if (precision === "mes") return `${month.charAt(0).toUpperCase()}${month.slice(1)} ${year}`
  return `${weekday.slice(0, 3)} ${day} ${month.slice(0, 3)} ${year}`
}

const ROUNDS: Partial<Record<Contexto["instancia"]["tipo"], string>> = {
  final: "Final", semifinal: "Semifinal", cuartos: "Cuartos", octavos: "Octavos", sin_determinar: "",
}

// El repechaje se aclara siempre (D5): "Repechaje, final".
const inRepechage = (text: string, { cuadro }: Pick<Contexto, "cuadro">) =>
  cuadro !== "repechaje" ? text : text ? `Repechaje, ${lowerFirst(text)}` : "Repechaje"

export const roundText = (p: Pick<Contexto, "instancia" | "cuadro">) => inRepechage(ROUNDS[p.instancia.tipo] ?? p.instancia.etiqueta, p)

// ── Títulos y finales ────────────────────────────────────────────────────────

export interface TitleRow {
  label: string
  name: string
  year: string
  category: string
  isTitle: boolean
}

export interface TitlesSection {
  heading: "Títulos y finales" | "Mejor resultado"
  rows: TitleRow[]
}

/**
 * "Campeona" o "Campeón", igual en todo el perfil: femenino si jugó alguna categoría de Damas. Quien
 * solo jugó mixto queda en masculino, porque no se guarda el género (provisorio, OQ-91).
 */
export const playedWomens = ({ partidos, logros, rondas }: HistorialJugador) =>
  [...partidos, ...logros, ...rondas].some(({ categoria }) => /\bdamas\b/i.test(categoria?.nombre ?? ""))

export function titleLabel(tipo: Logro["tipo"], women: boolean): string {
  switch (tipo) {
    case "campeon":
      return women ? "Campeona" : "Campeón"
    case "subcampeon":
      return women ? "Subcampeona" : "Subcampeón"
    case "campeon_repechaje":
      return women ? "Ganadora del repechaje" : "Ganador del repechaje"
    case "finalista":
      return "Finalista"
  }
}

/** "Fecha 3" o "Sin determinar" no son una ronda a la que se llega. */
export const palmaresOf = (history: HistorialJugador) =>
  calcularPalmares({
    ...history,
    rondas: history.rondas.filter((r) => r.instancia.tipo !== "fecha" && r.instancia.tipo !== "sin_determinar"),
  })

/** null: no hay nada para mostrar y la sección no va. */
export function titlesSection(history: HistorialJugador): TitlesSection | null {
  const { titulos, finales, campeonRepechaje, mejorRonda } = palmaresOf(history)
  const women = playedWomens(history)
  const row = (logro: Logro): TitleRow => ({
    label: titleLabel(logro.tipo, women),
    ...tournamentOf(logro),
    category: categoryOf(logro),
    isTitle: logro.tipo === "campeon",
  })
  const rows = [...titulos, ...finales, ...campeonRepechaje].map(row)
  if (titulos.length + finales.length > 0) return { heading: "Títulos y finales", rows }
  if (mejorRonda) {
    const { name, year } = tournamentOf(mejorRonda)
    rows.unshift({
      label: "Mejor resultado",
      name: inRepechage(mejorRonda.instancia.etiqueta, mejorRonda),
      year: `${name} ${year}`.trim(),
      category: categoryOf(mejorRonda),
      isTitle: false,
    })
  }
  return rows.length > 0 ? { heading: "Mejor resultado", rows } : null
}

// ── Récord y rivales ─────────────────────────────────────────────────────────

export interface RecordRow {
  label: string
  won: number
  lost: number
}

export function recordRows(partidos: readonly Partido[]): RecordRow[] {
  const { total, single, dobles } = calcularRecord(partidos)
  return ([["Total", total], ["Single", single], ["Dobles", dobles]] as const).map(([label, { ganados, perdidos }]) => ({
    label,
    won: ganados,
    lost: perdidos,
  }))
}

export interface RivalRow {
  id: string
  name: string
  href: string | null // al cara a cara
  matches: number
  won: number
  lost: number
}

export function rivalRows(partidos: readonly Partido[], owner: ProfileOwner, directory: ProfileDirectory): RivalRow[] {
  return rivalesFrecuentes(partidos, RIVALS_SHOWN).map((r) => ({
    id: r.playerId,
    ...rivalLink(r, owner, directory),
    matches: r.partidos,
    won: r.ganados,
    lost: r.perdidos,
  }))
}

// ── Historial ────────────────────────────────────────────────────────────────

export interface RivalName {
  name: string
  href: string | null // al cara a cara; null: sin ficha
}

export interface MatchRow {
  id: string
  won: boolean
  rivals: RivalName[]
  partner: string | null
  sets: string[] // vistos desde el jugador
  retired: boolean
  where: string // "Cuartos · Sáb 13 mar 2027"
}

export interface MatchGroup {
  id: string
  competition: string
  tournament: string
  category: string
  matches: MatchRow[]
}

/** El nombre de su ficha o, si no tiene, el que se cargó en el partido. */
export const nameOf = ({ playerId, nombre }: Jugador, directory: ProfileDirectory) => (playerId && directory.get(playerId)?.name) || nombre

// Cada rival con ficha lleva al cara a cara entre los dos (J1).
function rivalLink(rival: Jugador, owner: ProfileOwner, directory: ProfileDirectory): RivalName {
  const profile = rival.playerId ? directory.get(rival.playerId) : undefined
  return { name: nameOf(rival, directory), href: profile ? headToHeadPath(owner.slug, profile.slug) : null }
}

/** Los sets, vistos desde el jugador del historial. */
export function setsOf({ marcador, posicionEnMarcador }: Partido): string[] {
  const score = normalizeScore(marcador)
  if (!score) return []
  return scoreFromWinnerSide(score, posicionEnMarcador === 2 ? "b" : "a").split(" ").map((set) => set.replace(/^\[(.*)\]$/, "$1"))
}

export const partnerOf = ({ modalidad, ladoPropio }: Partido, playerId: string) =>
  modalidad === "dobles" ? ladoPropio.find((j) => j.playerId !== playerId) : undefined

function matchRow(p: Partido, owner: ProfileOwner, directory: ProfileDirectory): MatchRow {
  const partner = partnerOf(p, owner.id)
  return {
    id: p.id,
    won: p.resultado === "ganado",
    rivals: p.ladoRival.map((j) => rivalLink(j, owner, directory)),
    partner: partner ? nameOf(partner, directory) : null,
    sets: setsOf(p),
    retired: !!p.conRetiro,
    where: [roundText(p), dateText(p.fecha)].filter(Boolean).join(" · "),
  }
}

/** Los partidos del filtro, por torneo y categoría, de lo más nuevo a lo más viejo. */
export function matchGroups(
  partidos: readonly Partido[], // ya ordenados
  owner: ProfileOwner,
  filter: ProfileFilter,
  directory: ProfileDirectory,
): { count: number; groups: MatchGroup[] } {
  const shown = filtrarPartidos(partidos, { modalidad: filter.mod }).filter((p) => !filter.comp || competitionOf(p.competencia) === filter.comp)
  const groups = new Map<string, MatchGroup>()
  for (const p of shown) {
    const id = `${p.torneo.id}|${p.categoria?.id ?? ""}`
    const group = groups.get(id) ?? {
      id,
      competition: COMPETITIONS[competitionOf(p.competencia)],
      tournament: tournamentText(p),
      category: categoryOf(p),
      matches: [],
    }
    group.matches.push(matchRow(p, owner, directory))
    groups.set(id, group)
  }
  return { count: shown.length, groups: [...groups.values()] }
}
