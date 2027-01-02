// Circuito mensual. La ronda y el campeón salen de la misma lógica que usa la
// página pública de la categoría (lib/circuito/); acá no se numera nada propio.
// Cuando los datos no alcanzan para saberlo, queda "sin determinar".

import { classifyMainBracketSections, type DisplayMatch } from "@/lib/circuito/bracketDisplay"
import { bracketRoundLabel, buildBracketTree } from "@/lib/circuito/bracketTree"
import { categoryStatus, pureStandingsUntil2026 } from "@/lib/circuito/categoryStatus"
import { drawFormat } from "@/lib/circuito/drawFormat"
import { CIRCUITO_FORMAT_SPEC } from "@/lib/circuito/formatSpec"
import { nextPowerOfTwo, selectDrawRule } from "@/lib/circuito/generateBracket"
import { usesRules2027 } from "@/lib/circuito/season"
import { buildZoneTable, decidedPlaces, type ZoneRules, type ZoneTieChoice } from "@/lib/circuito/zoneTable"
import type { Contexto, Fecha, HistorialJugador, Instancia, Logro, Modalidad, TipoInstancia } from "../types"
import {
  PRIMER_ANIO,
  SIN_DETERMINAR,
  historialVacio,
  instancia,
  jugadoresDeParticipante,
  marcadorIncompleto,
  marcadorDesdeElGanador,
} from "./shared"

export interface CircuitoEditionInput {
  id: string
  name: string
  month: number
  year: number
}

export interface CircuitoCategoryInput {
  id: string
  edition_id: string
  name: string
  type: string // "single" | "dobles"
  draw_size: number | null
}

export interface CircuitoParticipantInput {
  id: string
  category_id: string
  player_id: string | null
  player_2_id: string | null
  display_name: string
  seed: number | null
}

export interface CircuitoMatchInput {
  id: string
  category_id: string
  bracket: "main" | "repechaje"
  round_number: number
  position: number
  zone: "A" | "B" | null
  participant_a_id: string | null
  participant_b_id: string | null
  score: string | null
  winner_id: string | null
  status: string
  is_walkover: boolean
  is_retirement?: boolean
  third_set_is_super_tiebreak?: boolean | null
  scheduled_date?: string | null
}

export interface CircuitoRows {
  editions: CircuitoEditionInput[]
  categories: CircuitoCategoryInput[]
  participants: CircuitoParticipantInput[]
  matches: CircuitoMatchInput[]
  players: { id: string; display_name: string }[]
  // Empates de zona que definió el organizador, por categoría (desde 2027).
  tieChoices?: (categoryId: string) => ZoneTieChoice[]
}

export interface CircuitoRondas {
  instancias: Map<string, Instancia> // por id de partido
  campeonId: string | null // participante
  finalistaId: string | null
  campeonRepechajeId: string | null
}

const TIPO_DESDE_LA_FINAL: TipoInstancia[] = ["final", "semifinal", "cuartos", "octavos"]

function eliminatoria(round: number, total: number): Instancia {
  return instancia(TIPO_DESDE_LA_FINAL[total - round] ?? "eliminatoria", bracketRoundLabel(round, total))
}

function rival(m: CircuitoMatchInput, id: string): string | null {
  return m.participant_a_id === id ? m.participant_b_id : m.participant_a_id
}

interface Eliminacion {
  instancias: Map<string, Instancia>
  campeonId: string | null
  finalistaId: string | null
}

// Cuadro de eliminación (principal de 8+ y repechaje). Primero el árbol de la
// página (buildBracketTree). Si no arma, la página cae a numerar desde la
// última ronda (eliminationSections): acá eso solo se acepta si los resultados
// son los de una eliminación directa cerrada (una final, nadie pierde dos
// veces y el único invicto es su ganador).
function eliminacion(matches: CircuitoMatchInput[], fromPanel: boolean, rondasEsperadas: number | null): Eliminacion {
  const sinDatos: Eliminacion = {
    instancias: new Map(matches.map((m) => [m.id, SIN_DETERMINAR])),
    campeonId: null,
    finalistaId: null,
  }
  const armar = (total: number, final: CircuitoMatchInput | undefined, campeonId: string | null): Eliminacion => ({
    instancias: new Map(matches.map((m) => [m.id, eliminatoria(m.round_number, total)])),
    campeonId,
    finalistaId: campeonId && final ? rival(final, campeonId) : null,
  })

  const tree = buildBracketTree(matches, {}, { fromPanel })
  if (tree) {
    // Un árbol más chico que el cuadro es un cuadro a medio cargar.
    if (rondasEsperadas !== null && tree.rounds.length !== rondasEsperadas) return sinDatos
    const finalId = tree.rounds[tree.rounds.length - 1].matches[0].id
    return armar(tree.rounds.length, matches.find((m) => m.id === finalId), tree.champion?.id ?? null)
  }

  const total = Math.max(0, ...matches.map((m) => m.round_number))
  const finales = matches.filter((m) => m.round_number === total)
  if (finales.length !== 1 || !finales[0].winner_id) return sinDatos
  const derrotas = new Map<string, number>()
  const jugadores = new Set<string>()
  for (const m of matches) {
    for (const id of [m.participant_a_id, m.participant_b_id]) if (id) jugadores.add(id)
    if (m.winner_id && m.participant_a_id && m.participant_b_id) {
      const perdedor = rival(m, m.winner_id)!
      derrotas.set(perdedor, (derrotas.get(perdedor) ?? 0) + 1)
    }
  }
  const invictos = [...jugadores].filter((id) => !derrotas.has(id))
  if (invictos.length !== 1 || invictos[0] !== finales[0].winner_id) return sinDatos
  if ([...derrotas.values()].some((n) => n > 1)) return sinDatos
  return armar(total, finales[0], finales[0].winner_id)
}

// categoryStatus nombra al campeón: con el id como nombre, devuelve su id.
const porParticipante = (participants: CircuitoParticipantInput[]) =>
  Object.fromEntries(participants.map((p) => [p.id, { name: p.id, seed: p.seed }]))

// El campeón y el segundo salen de la misma tabla, con los partidos en el mismo orden.
const enOrden = (matches: CircuitoMatchInput[]) =>
  matches.toSorted((a, b) => a.round_number - b.round_number || a.position - b.position)

const par = (m: CircuitoMatchInput) => [m.participant_a_id, m.participant_b_id].sort().join("|")

// Formatos con zona (4 a 7 inscriptos).
function conZona(
  format: "round_robin_pure" | "round_robin_with_final" | "groups_then_knockout",
  drawSize: number | null,
  matches: CircuitoMatchInput[],
  participants: CircuitoParticipantInput[],
  rules?: ZoneRules,
): Eliminacion {
  const estado = categoryStatus(drawSize, matches, porParticipante(participants), rules)
  let campeonId = estado.kind === "finished" ? estado.champion : null
  const instancias = new Map<string, Instancia>()
  const todas = (i: Instancia, lista = matches) => lista.forEach((m) => instancias.set(m.id, i))
  const zona = (z?: string | null) => instancia("zona", z ? `Zona ${z}` : "Todos contra todos")
  const final = instancia("final", "Final")
  const semi = instancia("semifinal", "Semifinales")
  const cerrar = (finalMatch: CircuitoMatchInput | undefined): Eliminacion => ({
    instancias,
    campeonId,
    finalistaId: campeonId && finalMatch ? rival(finalMatch, campeonId) : null,
  })

  // Todos contra todos sin final: no hay finalista; el segundo sale de segundoSinFinal.
  if (format === "round_robin_pure") {
    todas(zona())
    return cerrar(undefined)
  }

  // Numeración del motor propio: 1 = zona, 2 = final o semis, 3 = final.
  const ronda = (n: number) => matches.filter((m) => m.round_number === n)
  const delMotor =
    format === "round_robin_with_final"
      ? matches.every((m) => m.round_number <= 2) && ronda(2).length === 1
      : matches.some((m) => m.zone)
  if (delMotor) {
    ronda(1).forEach((m) => instancias.set(m.id, zona(format === "groups_then_knockout" ? m.zone : null)))
    if (format === "groups_then_knockout") {
      todas(semi, ronda(2))
      todas(final, ronda(3))
    } else {
      todas(final, ronda(2))
    }
    return cerrar(ronda(format === "groups_then_knockout" ? 3 : 2)[0])
  }

  // Import de Challonge: la reconstrucción de la página (bracketDisplay.ts).
  const sections = classifyMainBracketSections(matches as DisplayMatch[])
  const de = (label: string) => (sections.find((s) => s.label === label)?.matches ?? []) as CircuitoMatchInput[]
  const finales = de("Final")
  const finalMatch = finales.length === 1 ? finales[0] : undefined
  const finalistas = finalMatch ? [finalMatch.participant_a_id, finalMatch.participant_b_id] : []

  if (format === "groups_then_knockout") {
    const semis = de("Semifinales")
    const fiable =
      !!finalMatch &&
      de("Zona A").length > 0 &&
      de("Zona B").length > 0 &&
      semis.length === 2 &&
      semis.every((m) => m.winner_id && finalistas.includes(m.winner_id))
    if (!fiable) {
      todas(SIN_DETERMINAR)
      campeonId = null
      return cerrar(undefined)
    }
    todas(zona("A"), de("Zona A"))
    todas(zona("B"), de("Zona B"))
    todas(semi, semis)
    todas(final, finales)
  } else {
    // Sin un par repetido no hay final identificada: puede no haberse jugado.
    todas(zona())
    if (finalMatch) todas(final, finales)
  }

  if (!finalMatch) return cerrar(undefined)

  // El par de la final también se cruzó en la zona, y el orden guardado no
  // dice cuál de los dos partidos es la final: los dos quedan sin determinar.
  // El campeón se sabe solo si los ganó el mismo.
  const cruces = matches.filter((m) => par(m) === par(finalMatch))
  if (cruces.length > 1) {
    todas(SIN_DETERMINAR, cruces)
    const ganadores = new Set(cruces.map((m) => m.winner_id))
    campeonId = ganadores.size === 1 ? finalMatch.winner_id : null
  } else {
    campeonId = finalMatch.winner_id
  }
  return cerrar(finalMatch)
}

export function circuitoRondas(
  drawSize: number | null,
  matches: CircuitoMatchInput[],
  participants: CircuitoParticipantInput[],
  rules?: ZoneRules,
): CircuitoRondas {
  const ordenados = enOrden(matches)
  const main = ordenados.filter((m) => m.bracket === "main")
  const rep = ordenados.filter((m) => m.bracket === "repechaje")
  // Importado sin draw_size: con las zonas numeradas se sabe la ronda de cada partido,
  // aunque falten las semifinales o la final (sin ellas no hay campeón).
  const format = drawFormat(drawSize, main) ?? (!drawSize && main.some((m) => m.zone) ? "groups_then_knockout" : null)

  let principal: Eliminacion = {
    instancias: new Map(main.map((m) => [m.id, SIN_DETERMINAR])),
    campeonId: null,
    finalistaId: null,
  }
  if (format && main.length > 0) {
    principal =
      format === "single_elimination"
        ? eliminacion(main, false, Math.log2(nextPowerOfTwo(drawSize!)))
        : conZona(format, drawSize, main, participants, rules)
  }
  const repechaje = rep.length > 0 ? eliminacion(rep, true, null) : null

  return {
    instancias: new Map([...principal.instancias, ...(repechaje?.instancias ?? [])]),
    campeonId: principal.campeonId,
    finalistaId: principal.finalistaId,
    campeonRepechajeId: repechaje?.campeonId ?? null,
  }
}

// Con 5 inscriptos no hay final y el 2.º de la tabla es el subcampeón
// (reglas-circuito-del-parque.md, "Formato del torneo"; J2). null en los demás formatos y con
// un empate sin definir. Hasta 2026 decide la tabla de esos años, igual que en la página y el Ranking.
export function segundoSinFinal(
  drawSize: number | null,
  matches: CircuitoMatchInput[],
  participants: CircuitoParticipantInput[],
  rules: ZoneRules,
): string | null {
  if (selectDrawRule(drawSize ?? 0, CIRCUITO_FORMAT_SPEC)?.format !== "round_robin_pure") return null
  const main = enOrden(matches).filter((m) => m.bracket === "main")
  if (!usesRules2027(rules.year)) return pureStandingsUntil2026(main, porParticipante(participants))[1]?.id ?? null
  const ids = new Set(main.flatMap((m) => [m.participant_a_id, m.participant_b_id]).filter((id): id is string => !!id))
  return decidedPlaces(buildZoneTable([...ids], main, rules))[1]
}

// Un partido con día cargado (desde 2027) lleva ese día. Los demás, el mes de la edición
// (R7, H10); si otros de la categoría tienen día, se ordenan junto al último hasta su
// instancia: una final sin día no queda debajo de una semifinal con día.
function fechaDe(m: CircuitoMatchInput, matches: CircuitoMatchInput[], instancias: CircuitoRondas["instancias"], mes: Fecha): Fecha {
  if (m.scheduled_date) return { valor: m.scheduled_date.slice(0, 10), precision: "dia" }
  const fechados = matches.filter((x) => x.scheduled_date)
  const delCuadro = fechados.filter((x) => x.bracket === m.bracket)
  const referencia = delCuadro.length > 0 ? delCuadro : fechados
  const avance = (x: CircuitoMatchInput) => (instancias.get(x.id) ?? SIN_DETERMINAR).avance
  const dias = (lista: CircuitoMatchInput[]) => lista.map((x) => x.scheduled_date!.slice(0, 10)).sort()
  const orden = dias(referencia.filter((x) => avance(x) <= avance(m))).at(-1) ?? dias(referencia)[0]
  return orden ? { ...mes, orden } : mes
}

export function adaptCircuito(rows: CircuitoRows, playerId: string): HistorialJugador {
  const out = historialVacio()
  const nombres = new Map(rows.players.map((p) => [p.id, p.display_name]))
  const ediciones = new Map(rows.editions.map((e) => [e.id, e]))

  for (const category of rows.categories) {
    const edition = ediciones.get(category.edition_id)
    if (!edition || edition.year < PRIMER_ANIO) continue
    const participants = rows.participants.filter((p) => p.category_id === category.id)
    const propios = new Set(
      participants.filter((p) => p.player_id === playerId || p.player_2_id === playerId).map((p) => p.id),
    )
    if (propios.size === 0) continue

    const matches = rows.matches.filter((m) => m.category_id === category.id)
    const reglas = { year: edition.year, tieChoices: rows.tieChoices?.(category.id) ?? [] }
    const rondas = circuitoRondas(category.draw_size, matches, participants, reglas)
    const modalidad: Modalidad = category.type === "dobles" ? "dobles" : "single"
    const porId = new Map(participants.map((p) => [p.id, p]))
    const jugadores = (id: string) => {
      const p = porId.get(id)
      return p ? jugadoresDeParticipante({ ...p, nombre: p.display_name }, modalidad, nombres) : []
    }
    const base = {
      competencia: "circuito" as const,
      modalidad,
      torneo: { id: edition.id, nombre: edition.name, anio: edition.year },
      categoria: { id: category.id, nombre: category.name },
      // R7: el mes de la edición; el de cada partido, en fechaDe.
      fecha: { valor: `${edition.year}-${String(edition.month).padStart(2, "0")}`, precision: "mes" as const },
    }

    for (const m of matches) {
      const soyA = !!m.participant_a_id && propios.has(m.participant_a_id)
      const soyB = !!m.participant_b_id && propios.has(m.participant_b_id)
      if (!soyA && !soyB) continue
      const contexto: Contexto = {
        ...base,
        cuadro: m.bracket === "repechaje" ? "repechaje" : "principal",
        instancia: rondas.instancias.get(m.id) ?? SIN_DETERMINAR,
        fecha: fechaDe(m, matches, rondas.instancias, base.fecha),
      }
      out.rondas.push(contexto)

      // R5: los WO no figuran. Sin rival o sin ganador no es un partido jugado.
      if (m.is_walkover || !m.participant_a_id || !m.participant_b_id) continue
      if (m.winner_id !== m.participant_a_id && m.winner_id !== m.participant_b_id) continue
      const propio = jugadores(soyA ? m.participant_a_id : m.participant_b_id)
      out.partidos.push({
        ...contexto,
        id: `circuito:${m.id}`,
        ladoPropio: propio,
        ladoRival: jugadores(soyA ? m.participant_b_id : m.participant_a_id),
        ...marcadorDesdeElGanador(m.score, m.winner_id === m.participant_b_id, !soyA),
        secuencia: { ronda: m.round_number, posicion: m.position },
        resultado: propios.has(m.winner_id) ? "ganado" : "perdido",
        esWO: false,
        marcadorIncompleto: marcadorIncompleto(m.score),
        ...(m.is_retirement && { conRetiro: true }),
      })
    }

    const logro = (tipo: Logro["tipo"], id: string | null) => {
      if (id && propios.has(id)) out.logros.push({ ...base, tipo, porEquipo: false })
    }
    logro("campeon", rondas.campeonId)
    logro("finalista", rondas.finalistaId)
    // Con el campeón definido: antes de eso la tabla todavía puede cambiar.
    if (rondas.campeonId) logro("subcampeon", segundoSinFinal(category.draw_size, matches, participants, reglas))
    logro("campeon_repechaje", rondas.campeonRepechajeId)
  }

  return out
}
