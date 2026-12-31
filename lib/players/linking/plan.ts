// Plan de vínculos (Mid Master e Interparque): qué se escribe y qué queda para
// decisión manual. Nunca pisa un vínculo puesto ni toca fichas de `players`.

import type { NamedPlayer } from "../similarNames"
import { normalizeType } from "../../data/mid-master/types"
import type { LinkDecision } from "./csv"
import { describeCandidates, isPlaceholderName, resolveName } from "./match"

export type LinkColumn = "player_id" | "player_2_id"

export interface LinkChange {
  rowId: string
  column: LinkColumn
  playerId: string
  playerName: string
  label: string
  source: "nombre" | "decisión"
}

export type IssueKind = "review" | "multiple" | "none" | "conflict" | "format" | "decision"

export interface LinkIssue {
  kind: IssueKind
  rowId: string
  label: string
  detail: string
}

export interface LinkPlan {
  changes: LinkChange[]
  issues: LinkIssue[]
  excluded: number // byes y "A confirmar"
}

export interface MidMasterRow {
  id: string
  category_id: string
  name: string
  player_id: string | null
  player_2_id: string | null
}

export interface MidMasterCategory {
  id: string
  type: string
  label: string
}

export interface InterparqueRow {
  id: string
  edition_id: string
  name: string
  label: string
  player_id: string | null
}

// Candidato a escribir: `scope` es dónde el jugador no puede repetirse (la categoría del
// Master o la edición de Interparque).
type Proposal = LinkChange & { scope: string }

function autoMatch(
  name: string,
  players: readonly NamedPlayer[],
): { player: NamedPlayer } | { kind: IssueKind; detail: string } {
  const r = resolveName(name, players)
  switch (r.kind) {
    case "same":
      return { player: r.player }
    case "similar":
      return { kind: "review", detail: `"${name}" se parece a ${describeCandidates([r.player])}` }
    case "multiple":
      return { kind: "multiple", detail: `"${name}" puede ser: ${describeCandidates(r.players)}` }
    case "none":
      return { kind: "none", detail: `"${name}" no coincide con ninguna ficha activa` }
  }
}

interface Slot {
  column: LinkColumn
  name: string | null // null: no hay nombre del que emparejar
  current: string | null
  decided: string | null
}

function proposeSlot(
  slot: Slot,
  row: { rowId: string; label: string; scope: string },
  players: readonly NamedPlayer[],
  byId: ReadonlyMap<string, NamedPlayer>,
  proposals: Proposal[],
  issues: LinkIssue[],
) {
  const issue = (kind: IssueKind, detail: string) =>
    issues.push({ kind, rowId: row.rowId, label: row.label, detail: `${slot.column}: ${detail}` })
  const propose = (player: NamedPlayer, source: LinkChange["source"]) =>
    proposals.push({ ...row, column: slot.column, playerId: player.id, playerName: player.displayName, source })

  if (slot.current) {
    if (slot.decided && slot.decided !== slot.current) issue("decision", `ya está vinculado a ${slot.current}; no se pisa`)
    return
  }
  if (slot.decided) {
    const player = byId.get(slot.decided)
    if (player) propose(player, "decisión")
    else issue("decision", `${slot.decided} no existe o no es una ficha activa`)
    return
  }
  if (slot.name === null || isPlaceholderName(slot.name)) return
  const found = autoMatch(slot.name, players)
  if ("player" in found) propose(found.player, "nombre")
  else issue(found.kind, found.detail)
}

// Un jugador no puede quedar dos veces en la misma categoría o edición (`where`: cómo se
// nombra en el aviso). Las decisiones manuales tienen prioridad; si aun así compiten dos, no se vincula ninguna.
function dropDuplicates(proposals: Proposal[], used: ReadonlySet<string>, issues: LinkIssue[], where: string): LinkChange[] {
  const keyOf = (p: Proposal) => `${p.scope}|${p.playerId}`
  const groups = new Map<string, Proposal[]>()
  for (const p of proposals) groups.set(keyOf(p), [...(groups.get(keyOf(p)) ?? []), p])

  return proposals.flatMap(({ scope, ...change }) => {
    const key = `${scope}|${change.playerId}`
    const group = groups.get(key)!
    const decided = group.filter((p) => p.source === "decisión")
    const winners = decided.length > 0 ? decided : group
    const wins = winners.length === 1 && winners[0].rowId === change.rowId && winners[0].column === change.column
    if (!used.has(key) && wins) return [change]
    issues.push({
      kind: "conflict",
      rowId: change.rowId,
      label: change.label,
      detail: `${change.column}: ${change.playerName} [${change.playerId}] quedaría repetido en ${where}`,
    })
    return []
  })
}

export function planMidMasterLinks(input: {
  participants: readonly MidMasterRow[]
  categories: readonly MidMasterCategory[]
  players: readonly NamedPlayer[] // solo fichas activas
  decisions?: readonly LinkDecision[]
}): LinkPlan {
  const categories = new Map(input.categories.map((c) => [c.id, c]))
  const byId = new Map(input.players.map((p) => [p.id, p]))
  const decisions = new Map((input.decisions ?? []).map((d) => [d.targetId, d]))
  const issues: LinkIssue[] = []
  const proposals: Proposal[] = []
  const used = new Set<string>()
  let excluded = 0

  for (const row of input.participants) {
    for (const id of [row.player_id, row.player_2_id]) if (id) used.add(`${row.category_id}|${id}`)
  }

  for (const row of input.participants) {
    const category = categories.get(row.category_id)
    const label = `${category?.label ?? "Categoría desconocida"} · ${row.name} (${row.id})`
    const decision = decisions.get(row.id)
    decisions.delete(row.id)
    const issue = (kind: IssueKind, detail: string) => issues.push({ kind, rowId: row.id, label, detail })

    if (isPlaceholderName(row.name)) {
      excluded++
      if (decision) issue("decision", "es un bye o un lugar a confirmar: no se vincula")
      continue
    }
    if (!category) {
      issue("format", "no se encontró la categoría")
      continue
    }

    const doubles = normalizeType(category.type) === "doubles"
    const parts = row.name.split("/").map((p) => p.trim())
    const wellFormed = parts.length === (doubles ? 2 : 1)
    if (!wellFormed && (!row.player_id || (doubles && !row.player_2_id))) {
      issue("format", doubles ? 'pareja sin el formato "Jugador 1 / Jugador 2"' : "categoría de single con más de un nombre")
    }
    if (!doubles && decision?.player2Id) issue("decision", "player_2_id en una categoría de single: se ignora")

    const slots: Slot[] = [
      { column: "player_id", name: wellFormed ? parts[0] : null, current: row.player_id, decided: decision?.playerId ?? null },
    ]
    if (doubles) {
      slots.push({ column: "player_2_id", name: wellFormed ? parts[1] : null, current: row.player_2_id, decided: decision?.player2Id ?? null })
    }
    for (const slot of slots) {
      proposeSlot(slot, { rowId: row.id, label, scope: row.category_id }, input.players, byId, proposals, issues)
    }
  }

  for (const id of decisions.keys()) {
    issues.push({ kind: "decision", rowId: id, label: id, detail: "no existe ese participante" })
  }
  return { changes: dropDuplicates(proposals, used, issues, "la categoría"), issues, excluded }
}

export function planInterparqueLinks(input: {
  rows: readonly InterparqueRow[]
  players: readonly NamedPlayer[] // solo fichas activas
  decisions?: readonly LinkDecision[]
}): LinkPlan {
  const byId = new Map(input.players.map((p) => [p.id, p]))
  const decisions = new Map((input.decisions ?? []).map((d) => [d.targetId, d]))
  const issues: LinkIssue[] = []
  const proposals: Proposal[] = []
  const used = new Set(input.rows.filter((r) => r.player_id).map((r) => `${r.edition_id}|${r.player_id}`))
  let excluded = 0

  for (const row of input.rows) {
    const decision = decisions.get(row.id)
    decisions.delete(row.id)
    if (isPlaceholderName(row.name)) {
      excluded++
      continue
    }
    proposeSlot(
      { column: "player_id", name: row.name, current: row.player_id, decided: decision?.playerId ?? null },
      { rowId: row.id, label: `${row.label} · ${row.name} (${row.id})`, scope: row.edition_id },
      input.players,
      byId,
      proposals,
      issues,
    )
  }

  for (const id of decisions.keys()) {
    issues.push({ kind: "decision", rowId: id, label: id, detail: "no existe ese jugador de Interparque" })
  }
  return { changes: dropDuplicates(proposals, used, issues, "la edición"), issues, excluded }
}
