import { compareNames, nameTokens, tokensClose, type NameMatch } from "../similarNames"
import type { PlayerRow } from "./types"

// Sugerencia de vínculo por nombre contra `players`. Es orientativa: nada se
// vincula solo.
export interface Suggestion {
  result: "unique" | "multiple" | "none"
  // "same": mismas palabras; "similar": parecidas; "word": una sola palabra
  // (apellido suelto) que aparece en la ficha. null sin candidatos.
  basis: "same" | "similar" | "word" | null
  candidates: string[]
}

// compareNames acepta que una inicial valga por cualquier palabra: "Acosta
// Martin" sale parecido a "Masiero Diana M.A.". Para la auditoría, si alguno de
// los nombres tiene iniciales, todas sus palabras completas (y al menos una)
// tienen que estar en el otro. El panel sigue usando compareNames.
export function compareAuditNames(a: string, b: string): NameMatch | null {
  const match = compareNames(a, b)
  if (match !== "similar") return match
  const ta = nameTokens(a)
  const tb = nameTokens(b)
  const supported = (own: string[], other: string[]) => {
    const full = own.filter((t) => t.length > 1)
    if (full.length === own.length) return true
    return full.length > 0 && full.every((t) => other.some((u) => u.length > 1 && tokensClose(t, u)))
  }
  return supported(ta, tb) && supported(tb, ta) ? match : null
}

export function suggestPlayer(name: string, players: PlayerRow[]): Suggestion {
  const active = players.filter((p) => p.active)
  const tokens = nameTokens(name)
  let basis: Suggestion["basis"] = "same"
  let found = active.filter((p) => compareAuditNames(name, p.display_name) === "same")

  if (found.length === 0) {
    basis = "similar"
    found = active.filter((p) => compareAuditNames(name, p.display_name) === "similar")
  }
  // compareNames no compara palabras sueltas: en dobles suele venir solo el apellido.
  if (found.length === 0 && tokens.length === 1) {
    basis = "word"
    found = active.filter((p) => nameTokens(p.display_name).includes(tokens[0]))
  }

  return {
    result: found.length === 0 ? "none" : found.length === 1 ? "unique" : "multiple",
    basis: found.length === 0 ? null : basis,
    candidates: found.map((p) => p.display_name),
  }
}

// "Pérez / Gómez" o "Pérez - Gómez" → las dos personas. El guion sin espacios
// no separa: puede ser un apellido compuesto.
export function splitPair(name: string): string[] {
  return name
    .split(/\s*\/\s*|\s+-\s+/)
    .map((part) => part.trim())
    .filter(Boolean)
}
