// Informe en Markdown de los scripts de vínculo.

import type { IssueKind, LinkPlan } from "./plan"

export function linkReport(
  title: string,
  plan: LinkPlan,
  sections: ReadonlyArray<[IssueKind, string]>,
  notes: readonly string[] = [],
): string {
  const lines = [`# ${title}`, "", ...notes.map((n) => `> ${n}`), ...(notes.length ? [""] : [])]
  lines.push(`- Vínculos a escribir: ${plan.changes.length}`)
  for (const [kind, name] of sections) lines.push(`- ${name}: ${plan.issues.filter((i) => i.kind === kind).length}`)
  lines.push(`- Excluidos (bye / a confirmar): ${plan.excluded}`, "", `## Se vinculan (${plan.changes.length})`, "")
  for (const c of plan.changes) lines.push(`- ${c.label}: ${c.column} -> ${c.playerName} [${c.playerId}] (por ${c.source})`)
  for (const [kind, name] of sections) {
    const found = plan.issues.filter((i) => i.kind === kind)
    if (found.length === 0) continue
    lines.push("", `## ${name} (${found.length})`, "")
    for (const i of found) lines.push(`- ${i.label}: ${i.detail}`)
  }
  return lines.join("\n") + "\n"
}
