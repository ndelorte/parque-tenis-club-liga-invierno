import { auditCircuito } from "./circuito"
import { auditInterparque } from "./interparque"
import { auditLiga } from "./liga"
import { auditMasters } from "./masters"
import { auditPlayers } from "./players"
import type { Suggestion } from "./suggest"
import type { AuditData, Calculable, TableRead } from "./types"

const TABLE_NAMES: Record<keyof AuditData, string> = {
  players: "players",
  circuitoEditions: "circuito_editions",
  circuitoCategories: "circuito_categories",
  circuitoParticipants: "circuito_participants",
  circuitoMatches: "circuito_matches",
  mmEditions: "mid_master_editions",
  mmCategories: "mid_master_categories",
  mmParticipants: "mid_master_participants",
  mmMatches: "mid_master_matches",
  interparqueEditions: "interparque_editions",
  interparquePlayers: "interparque_players",
  interparqueMatches: "interparque_matches",
  tournaments: "tournaments",
  categories: "categories",
  series: "series",
  courtMatches: "court_matches",
}

export function percent({ calculable, total }: Calculable): string {
  return total === 0 ? "—" : `${((calculable * 100) / total).toFixed(1)} %`
}

// Avisos de las tablas que faltan para una sección. Vacío si están todas.
function problems(data: AuditData, keys: Array<keyof AuditData>): string[] {
  return keys.flatMap((key) => {
    const read: TableRead<unknown> = data[key]
    return read.error === null ? [] : [`> No se pudo leer \`${TABLE_NAMES[key]}\` con la clave pública: ${read.error}`]
  })
}

// Con RLS y sin policy de lectura la consulta devuelve vacío, sin error.
function emptyWarnings(data: AuditData, keys: Array<keyof AuditData>): string[] {
  return keys
    .filter((key) => data[key].rows?.length === 0)
    .map((key) => `> \`${TABLE_NAMES[key]}\` devolvió 0 filas (tabla vacía o sin lectura pública).`)
}

function table(headers: string[], rows: Array<Array<string | number>>): string[] {
  if (rows.length === 0) return ["Sin datos."]
  const line = (cells: Array<string | number>) => `| ${cells.map((c) => String(c).replace(/\|/g, "/")).join(" | ")} |`
  return [line(headers), line(headers.map(() => "---")), ...rows.map(line)]
}

function list(items: string[]): string[] {
  return items.length === 0 ? ["Ninguno."] : items.map((i) => `- ${i}`)
}

function describe(s: Suggestion | null): string {
  if (!s) return "sin sugerencia (`players` no legible)"
  if (s.result === "none") return "ninguna"
  const basis = { same: "mismo nombre", similar: "nombre parecido, a revisar", word: "solo apellido, a revisar" }[s.basis!]
  return `${s.result === "unique" ? "única" : "varias"} (${basis}): ${s.candidates.join("; ")}`
}

function countBy(suggestions: Array<Suggestion | null>): string {
  const count = (result: Suggestion["result"]) => suggestions.filter((s) => s?.result === result).length
  return `única ${count("unique")}, varias ${count("multiple")}, ninguna ${count("none")}`
}

export function buildReport(data: AuditData, date: string): { markdown: string; summary: string[] } {
  const out: string[] = [`# Auditoría de datos de jugadores — ${date}`, "", "Lectura con la clave pública. No modifica la base. Contiene nombres de personas: no versionar."]
  const summary: string[] = []
  const section = (title: string) => out.push("", `## ${title}`, "")
  const sub = (title: string) => out.push("", `### ${title}`, "")
  const h2h: Array<{ name: string; value: Calculable | null }> = []
  const players = data.players.rows

  section("1. Jugadores")
  out.push(...problems(data, ["players"]), ...emptyWarnings(data, ["players"]))
  if (players) {
    const r = auditPlayers(players)
    out.push(`Total: ${r.total} — activos: ${r.active} — inactivos: ${r.inactive}`)
    sub(`Duplicados seguros (${r.sure.length} grupos)`)
    out.push(...list(r.sure.map((g) => g.join(" · "))))
    sub(`Parecidos a revisar (${r.review.length} grupos)`)
    out.push(...list(r.review.map((g) => g.join(" · "))))
    sub(`Grupos con menos de dos fichas activas, ya unificados o dados de baja (${r.resolved.length})`)
    out.push(...list(r.resolved.map((g) => g.join(" · "))))
    summary.push(`Jugadores: ${r.total} (${r.active} activos, ${r.inactive} inactivos); duplicados pendientes: seguros ${r.sure.length}, a revisar ${r.review.length} (ya sin pendiente: ${r.resolved.length})`)
  }

  const circuitoKeys: Array<keyof AuditData> = ["circuitoEditions", "circuitoCategories", "circuitoParticipants", "circuitoMatches"]
  const { circuitoEditions, circuitoCategories, circuitoParticipants, circuitoMatches } = data
  // Participantes y partidos se leen por separado: si falta uno, sale el resto.
  const circuito =
    circuitoEditions.rows && circuitoCategories.rows && (circuitoParticipants.rows || circuitoMatches.rows)
      ? auditCircuito({
          editions: circuitoEditions.rows,
          categories: circuitoCategories.rows,
          participants: circuitoParticipants.rows ?? [],
          matches: circuitoMatches.rows ?? [],
        })
      : null

  section("2. Circuito mensual: participantes")
  out.push(...problems(data, circuitoKeys.slice(0, 3)), ...emptyWarnings(data, circuitoKeys.slice(0, 3)))
  if (circuito && circuitoParticipants.rows) {
    const sum = (key: "participants" | "toConfirm" | "unlinked" | "missingPartner") => circuito.byEdition.reduce((n, e) => n + e[key], 0)
    out.push(
      ...table(
        ["Edición", "Participantes", "A confirmar", "Sin player_id", "Dobles sin player_2_id"],
        [
          ...circuito.byEdition.map((e) => [e.edition, e.participants, e.toConfirm, e.unlinked, e.missingPartner]),
          ["**Total**", sum("participants"), sum("toConfirm"), sum("unlinked"), sum("missingPartner")],
        ],
      ),
    )
    sub(`Nombres sin player_id (${circuito.unlinkedNames.length})`)
    out.push(...list(circuito.unlinkedNames.map((n) => `${n.name} — ${n.where.join("; ")}`)))
    sub(`Parejas sin player_2_id (${circuito.missingPartnerNames.length})`)
    out.push(...list(circuito.missingPartnerNames.map((n) => `${n.name} — ${n.where.join("; ")}`)))
    summary.push(`Circuito: ${sum("participants")} participantes; ${sum("unlinked")} sin player_id; ${sum("missingPartner")} parejas sin player_2_id`)
  }

  section("3. Circuito mensual: partidos")
  out.push(...problems(data, ["circuitoEditions", "circuitoCategories", "circuitoMatches"]), ...emptyWarnings(data, ["circuitoMatches"]))
  if (circuito && circuitoMatches.rows) {
    const origin = { panel: "panel", imported: "importada", no_matches: "—" }
    out.push(
      "Origen: \"panel\" si el cuadro coincide con el que arma el motor (`isPanelGeneratedBracket`); si no, \"importada\". La cantidad de partidos incluye byes y lugares sin definir. WO sin marcar: marcador 6-0 6-0 (o 0-6 0-6) con `is_walkover = false`.",
      "",
    )
    if (!circuitoParticipants.rows) out.push("> Sin participantes no se puede determinar el origen de los cuadros.", "")
    out.push(
      ...table(
        ["Edición", "Categoría", "Origen", "Partidos", "Con ambos y sin ganador", "WO sin marcar (candidatos)", "Sin fecha"],
        circuito.categories.map((c) => [c.edition, c.category, origin[c.origin], c.matches, c.noWinner, c.walkoverCandidates, c.noDate]),
      ),
    )
    const sum = (rows: typeof circuito.categories, key: "matches" | "noWinner" | "walkoverCandidates" | "noDate") => rows.reduce((n, c) => n + c[key], 0)
    sub("Totales por origen")
    out.push(
      ...table(
        ["Origen", "Categorías", "Partidos", "Con ambos y sin ganador", "WO sin marcar (candidatos)", "Sin fecha"],
        (["panel", "imported"] as const).map((o) => {
          const rows = circuito.categories.filter((c) => c.origin === o)
          return [origin[o], rows.length, sum(rows, "matches"), sum(rows, "noWinner"), sum(rows, "walkoverCandidates"), sum(rows, "noDate")]
        }),
      ),
    )
    sub(`Categorías con participantes y sin partidos (${circuito.emptyCategories.length})`)
    out.push(...list(circuito.emptyCategories.map((c) => `${c.edition} — ${c.category} (${c.participants} participantes)`)))
    summary.push(
      `Partidos del Circuito: ${sum(circuito.categories, "matches")}; sin ganador ${sum(circuito.categories, "noWinner")}; WO candidatos ${sum(circuito.categories, "walkoverCandidates")}; sin fecha ${sum(circuito.categories, "noDate")}; categorías sin partidos ${circuito.emptyCategories.length}`,
    )
  }
  h2h.push({ name: "Circuito mensual", value: circuito && circuitoParticipants.rows && circuitoMatches.rows ? circuito.h2h : null })

  section("4. Mid Master / Final Master")
  const mmKeys: Array<keyof AuditData> = ["mmEditions", "mmCategories", "mmParticipants", "mmMatches"]
  out.push(...problems(data, mmKeys), ...emptyWarnings(data, mmKeys))
  const { mmEditions, mmCategories, mmParticipants, mmMatches } = data
  const masters =
    mmEditions.rows && mmCategories.rows && mmParticipants.rows
      ? auditMasters({
          editions: mmEditions.rows,
          categories: mmCategories.rows,
          participants: mmParticipants.rows,
          matches: mmMatches.rows ?? [],
          players,
        })
      : null
  if (masters) {
    out.push(
      "Los participantes \"bye\" (lugares libres) no se cuentan.",
      "",
      ...table(
        ["Edición", "Participantes", "Sin vincular"],
        masters.byEdition.map((e) => [e.edition, e.participants, e.unlinkedParticipants]),
      ),
    )
    for (const e of masters.byEdition) {
      sub(`${e.edition}: personas sin vincular (${e.unlinked.length}) — ${countBy(e.unlinked.map((u) => u.suggestion))}`)
      out.push(...list(e.unlinked.map((u) => `${u.name} (${u.category}${u.name === u.participant ? "" : `, pareja ${u.participant}`}) → ${describe(u.suggestion)}`)))
      summary.push(`${e.edition}: ${e.participants} participantes, ${e.unlinkedParticipants} sin vincular`)
    }
  }
  h2h.push({ name: "Mid Master / Final Master", value: masters && mmMatches.rows ? masters.h2h : null })

  section("5. Interparque")
  const ipKeys: Array<keyof AuditData> = ["interparqueEditions", "interparquePlayers", "interparqueMatches"]
  out.push(...problems(data, ipKeys), ...emptyWarnings(data, ipKeys))
  const { interparqueEditions, interparquePlayers, interparqueMatches } = data
  const interparque = interparquePlayers.rows
    ? auditInterparque({
        editions: interparqueEditions.rows ?? [],
        interparquePlayers: interparquePlayers.rows,
        matches: interparqueMatches.rows ?? [],
        players,
      })
    : null
  if (interparque) {
    const counts = countBy(interparque.people.map((p) => p.suggestion))
    out.push(`Personas distintas: ${interparque.people.length} — sugerencias: ${counts}`, "")
    out.push(...table(["Persona", "Ediciones", "Sugerencia"], interparque.people.map((p) => [p.name, p.editions.join(", "), describe(p.suggestion)])))
    summary.push(`Interparque: ${interparque.people.length} personas; sugerencias ${counts}`)
  }
  h2h.push({ name: "Interparque", value: interparque && interparqueMatches.rows ? interparque.h2h : null })

  section("6. Liga")
  const ligaKeys: Array<keyof AuditData> = ["tournaments", "categories", "series", "courtMatches"]
  out.push(...problems(data, ligaKeys), ...emptyWarnings(data, ligaKeys))
  const { tournaments, categories, series, courtMatches } = data
  const liga =
    tournaments.rows && categories.rows && series.rows && courtMatches.rows
      ? auditLiga({ tournaments: tournaments.rows, categories: categories.rows, series: series.rows, courts: courtMatches.rows })
      : null
  if (liga) {
    out.push("Cancha jugada: con marcador o ganador. Falta un jugador si alguno de los cuatro está vacío.", "")
    out.push(
      ...table(
        ["Edición", "Canchas jugadas", "Con algún jugador nulo", "De esas, WO de cancha"],
        liga.byEdition.map((e) => [e.edition, e.played, e.missingPlayers, e.missingPlayersWalkover]),
      ),
    )
    summary.push(`Liga: ${liga.byEdition.reduce((n, e) => n + e.played, 0)} canchas jugadas; ${liga.byEdition.reduce((n, e) => n + e.missingPlayers, 0)} con algún jugador nulo`)
  }
  h2h.push({ name: "Liga", value: liga?.h2h ?? null })

  section("7. Resumen para el cara a cara")
  out.push(
    "Calculable: tiene ganador y todos sus jugadores vinculados a `players`. Total: partidos con ambos lados definidos o con marcador (en la Liga, canchas jugadas; en Interparque, todos los cargados).",
    "",
    ...table(
      ["Competencia", "Calculables", "Total", "Porcentaje"],
      h2h.map(({ name, value }) => (value ? [name, value.calculable, value.total, percent(value)] : [name, "no legible", "no legible", "—"])),
    ),
  )
  if (interparque) {
    out.push("", `Interparque no tiene vínculo con \`players\`. Aceptando las coincidencias únicas serían calculables ${interparque.withUnique} de ${interparque.h2h.total}.`)
  }
  for (const { name, value } of h2h) {
    summary.push(`Cara a cara ${name}: ${value ? `${value.calculable}/${value.total} (${percent(value)})` : "no legible"}`)
  }

  return { markdown: `${out.join("\n")}\n`, summary }
}
