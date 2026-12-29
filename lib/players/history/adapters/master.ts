// Mid Master y Final Master (mismas tablas; se distinguen por el slug de la
// edición). La instancia es la columna `phase`; el campeón, el ganador de la
// final. Las ediciones en borrador (upcoming) no son públicas: no entran.

import { isFinalMasterSlug } from "@/lib/final-master/categories"
import type { Contexto, Fecha, HistorialJugador, Instancia, Modalidad } from "../types"
import {
  PRIMER_ANIO,
  SIN_DETERMINAR,
  historialVacio,
  instancia,
  jugadoresDeParticipante,
  marcadorIncompleto,
  marcadorGuardado,
} from "./shared"

export interface MasterRows {
  editions: { id: string; slug: string; name: string; year: number; status: string }[]
  categories: { id: string; edition_id: string; name: string; type: string }[]
  groups: { id: string; name: string }[]
  participants: {
    id: string
    category_id: string
    name: string
    player_id?: string | null
    player_2_id?: string | null
  }[]
  matches: {
    id: string
    category_id: string
    group_id: string | null
    phase: string // "group" | "semifinal" | "final"
    match_order?: number | null
    participant_1_id: string | null
    participant_2_id: string | null
    winner_participant_id: string | null
    scheduled_date: string | null
    score: string | null
    status: string
    is_walkover?: boolean // ausente sin la migración 025
  }[]
  players: { id: string; display_name: string }[]
}

// Un partido sin scheduled_date toma el mes de los fechados de su categoría (o,
// si no hay, de la edición): del último día jugado hasta su instancia y, si no
// hay ninguno, del primero posterior. Sin ningún fechado queda solo el año.
function fechaDe(
  m: MasterRows["matches"][number],
  categoria: MasterRows["matches"],
  edicion: MasterRows["matches"],
  anio: number,
): Fecha {
  if (m.scheduled_date) return { valor: m.scheduled_date.slice(0, 10), precision: "dia" }
  const fechados = (lista: MasterRows["matches"]) => lista.filter((x) => x.scheduled_date)
  const propios = fechados(categoria)
  const referencia = propios.length > 0 ? propios : fechados(edicion)
  const avance = (x: MasterRows["matches"][number]) => instanciaDe(x.phase, undefined).avance
  const dias = (lista: MasterRows["matches"]) => lista.map((x) => x.scheduled_date!.slice(0, 10)).sort()
  const dia = dias(referencia.filter((x) => avance(x) <= avance(m))).at(-1) ?? dias(referencia)[0]
  return dia ? { valor: dia.slice(0, 7), precision: "mes", orden: dia } : { valor: String(anio), precision: "anio" }
}

function instanciaDe(phase: string, groupName: string | undefined): Instancia {
  if (phase === "final") return instancia("final", "Final")
  if (phase === "semifinal") return instancia("semifinal", "Semifinales")
  if (phase !== "group") return SIN_DETERMINAR
  const zona = groupName?.replace(/^zona\s+/i, "").trim()
  return instancia("zona", zona ? `Zona ${zona}` : "Fase de zonas")
}

export function adaptMaster(rows: MasterRows, playerId: string): HistorialJugador {
  const out = historialVacio()
  const nombres = new Map(rows.players.map((p) => [p.id, p.display_name]))
  const ediciones = new Map(rows.editions.map((e) => [e.id, e]))
  const grupos = new Map(rows.groups.map((g) => [g.id, g.name]))

  for (const category of rows.categories) {
    const edition = ediciones.get(category.edition_id)
    if (!edition || edition.status === "upcoming" || edition.year < PRIMER_ANIO) continue
    const participants = rows.participants.filter((p) => p.category_id === category.id)
    const propios = new Set(
      participants.filter((p) => p.player_id === playerId || p.player_2_id === playerId).map((p) => p.id),
    )
    if (propios.size === 0) continue

    const modalidad: Modalidad = category.type === "single" || category.type === "singles" ? "single" : "dobles"
    const porId = new Map(participants.map((p) => [p.id, p]))
    const jugadores = (id: string) => {
      const p = porId.get(id)
      return p ? jugadoresDeParticipante({ ...p, nombre: p.name }, modalidad, nombres) : []
    }
    const base = {
      competencia: isFinalMasterSlug(edition.slug) ? ("final-master" as const) : ("mid-master" as const),
      modalidad,
      torneo: { id: edition.id, nombre: edition.name, anio: edition.year },
      categoria: { id: category.id, nombre: category.name },
      cuadro: "principal" as const,
    }
    const deLaCategoria = rows.matches.filter((m) => m.category_id === category.id)
    const categoriasEdicion = new Set(rows.categories.filter((c) => c.edition_id === edition.id).map((c) => c.id))
    const deLaEdicion = rows.matches.filter((m) => categoriasEdicion.has(m.category_id))

    for (const m of deLaCategoria) {
      const [a, b, w] = [m.participant_1_id, m.participant_2_id, m.winner_participant_id]
      const soyA = !!a && propios.has(a)
      const soyB = !!b && propios.has(b)
      if (!soyA && !soyB) continue
      const contexto: Contexto = {
        ...base,
        instancia: instanciaDe(m.phase, m.group_id ? grupos.get(m.group_id) : undefined),
        fecha: fechaDe(m, deLaCategoria, deLaEdicion, edition.year),
      }
      out.rondas.push(contexto)

      if (!a || !b || (w !== a && w !== b)) continue
      if (m.phase === "final") {
        const gane = propios.has(w)
        out.logros.push({ ...base, fecha: contexto.fecha, tipo: gane ? "campeon" : "finalista", porEquipo: false })
      }
      if (m.is_walkover || m.status === "walkover") continue // R5
      out.partidos.push({
        ...contexto,
        id: `${base.competencia}:${m.id}`,
        ladoPropio: jugadores(soyA ? a : b),
        ladoRival: jugadores(soyA ? b : a),
        ...marcadorGuardado(m.score, !soyA),
        secuencia: { ronda: null, posicion: m.match_order ?? null },
        resultado: propios.has(w) ? "ganado" : "perdido",
        esWO: false,
        marcadorIncompleto: marcadorIncompleto(m.score),
      })
    }
  }

  return out
}
