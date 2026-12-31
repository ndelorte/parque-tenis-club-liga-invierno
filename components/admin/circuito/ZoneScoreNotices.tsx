import { Notice } from "@/components/admin/states"
import type { DrawFormatKind } from "@/lib/circuito/types"
import type { ZoneScoreProblem } from "@/lib/circuito/zoneTies"

/** Zonas terminadas en las que no se sabe quiénes pasan por un marcador que no se puede contar. */
export function ZoneScoreNotices({
  problems,
  names,
  format,
}: {
  problems: readonly ZoneScoreProblem[]
  names: Record<string, string>
  format: DrawFormatKind | null
}) {
  const nameOf = (id: string | null) => names[id ?? ""] ?? "?"
  return problems.map(({ zone, matches }) => (
    <Notice
      key={zone}
      variant="error"
      title={
        format === "round_robin_pure"
          ? "No se sabe quiénes son el campeón y el subcampeón"
          : `No se sabe quiénes pasan de ${zone === "unica" ? "la zona" : `la Zona ${zone}`}`
      }
      className="mb-6"
    >
      <p>Hay marcadores que no se pueden contar para el desempate. Corregí el resultado de:</p>
      <ul className="mt-1 list-disc pl-5 [overflow-wrap:anywhere]">
        {matches.map((m) => (
          <li key={`${m.participant_a_id}-${m.participant_b_id}`}>
            {nameOf(m.participant_a_id)} contra {nameOf(m.participant_b_id)}: {m.score ?? "sin marcador"}
          </li>
        ))}
      </ul>
    </Notice>
  ))
}
