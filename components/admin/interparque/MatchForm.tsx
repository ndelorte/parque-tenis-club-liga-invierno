"use client"

import { useState } from "react"
import { Trash2, ChevronDown, ChevronUp } from "lucide-react"
import { updateInterparqueMatchResult, deleteInterparqueMatch } from "@/app/actions/interparque"
import type { InterparqueMatch, InterparquePlayerRow } from "@/lib/data/interparque"
import { isWalkoverScore } from "@/lib/interparque/walkover"

interface Props {
  match: InterparqueMatch
  players: InterparquePlayerRow[]
}

function playerName(players: InterparquePlayerRow[], id: string) {
  const player = players.find((p) => p.id === id)
  return player ? `${player.first_name} ${player.last_name}` : "—"
}

function fmtDate(d: string | null) {
  if (!d) return null
  const dt = new Date(d + "T12:00:00")
  return dt.toLocaleDateString("es-AR", { day: "numeric", month: "short" })
}

export function MatchForm({ match, players }: Props) {
  const [open, setOpen] = useState(false)
  const [score, setScore] = useState(match.score ?? "")
  const [isWalkover, setIsWalkover] = useState(match.is_walkover === true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")

  const nameA = playerName(players, match.player_a_id)
  const nameB = playerName(players, match.player_b_id)
  const isCompleted = match.status === "completed"

  function changeScore(value: string, walkover: boolean) {
    setScore(value)
    setIsWalkover(walkover)
    setSuccess("")
  }

  async function handleResult() {
    if (!score.trim()) { setError("Ingresá el score."); return }
    setLoading(true); setError(""); setSuccess("")
    const result = await updateInterparqueMatchResult(match.id, score.trim(), isWalkover)
    setLoading(false)
    // Con un aviso el formulario queda abierto para que se lea.
    if (result.ok) { setSuccess(result.notice ?? "Resultado guardado."); setOpen(!!result.notice) }
    else setError(result.error)
  }

  async function handleDelete() {
    if (!confirm("¿Eliminar este partido?")) return
    setLoading(true); setError("")
    await deleteInterparqueMatch(match.id)
    setLoading(false)
  }

  return (
    <div className="border-b border-border last:border-0">
      <div className="flex items-center gap-2 px-4 py-3">
        <span
          className={`size-2 shrink-0 rounded-full ${isCompleted ? "bg-win-soft0" : "bg-muted-foreground/30"}`}
        />

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-sm">
            <span
              className={`truncate ${isCompleted && match.winner_player_id === match.player_a_id ? "font-semibold text-foreground" : "text-muted-foreground"}`}
            >
              {nameA}
            </span>
            {isCompleted ? (
              <span className="shrink-0 font-mono text-xs font-semibold text-foreground">
                {match.score}
              </span>
            ) : (
              <span className="shrink-0 text-xs text-muted-foreground">vs</span>
            )}
            <span
              className={`truncate text-right ${isCompleted && match.winner_player_id === match.player_b_id ? "font-semibold text-foreground" : "text-muted-foreground"}`}
            >
              {nameB}
            </span>
          </div>
          {isCompleted && (
            <p className="mt-0.5 text-xs text-muted-foreground">
              {match.points_a} — {match.points_b} pts
              {match.match_date && ` · ${fmtDate(match.match_date)}`}
              {match.is_walkover && " · W.O."}
            </p>
          )}
          {!isCompleted && match.match_date && (
            <p className="mt-0.5 text-xs text-muted-foreground">{fmtDate(match.match_date)}</p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            onClick={handleDelete}
            disabled={loading}
            className="rounded p-1.5 text-muted-foreground hover:bg-loss-soft hover:text-loss"
            title="Eliminar partido"
          >
            <Trash2 className="size-3.5" />
          </button>
          <button
            onClick={() => { setOpen(!open); setError(""); setSuccess("") }}
            className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            {open ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
          </button>
        </div>
      </div>

      {open && (
        <div className="border-t border-border bg-card px-4 py-4">
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                Score — ej: 6-4 6-2 (o 6-4 6-7 10-8 con super tie-break)
              </label>
              <input
                type="text"
                value={score}
                onChange={(e) => changeScore(e.target.value, isWalkover && isWalkoverScore(e.target.value))}
                placeholder="6-4 6-2"
                className="w-full rounded border border-border-strong bg-card px-2 py-1.5 font-mono text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-brand/30"
              />
              <p className="mt-1 text-xs text-muted-foreground">
                Super tie-break: gana quien llega a 10+ puntos con 2 de diferencia (ej. 10-8, 11-9).
              </p>
              {/* WO (reglas-interparque.md): el ausente pierde 6-0 6-0 */}
              <div className="mt-2 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => changeScore("6-0 6-0", true)}
                  className="rounded border border-border-strong px-2 py-1 text-xs text-muted-foreground hover:bg-muted"
                >
                  WO a favor de {nameA}
                </button>
                <button
                  type="button"
                  onClick={() => changeScore("0-6 0-6", true)}
                  className="rounded border border-border-strong px-2 py-1 text-xs text-muted-foreground hover:bg-muted"
                >
                  WO a favor de {nameB}
                </button>
              </div>
              {isWalkoverScore(score) && (
                <label className="mt-1 flex min-h-11 w-fit cursor-pointer items-center gap-2 text-sm text-foreground">
                  <input
                    type="checkbox"
                    checked={isWalkover}
                    onChange={(e) => changeScore(score, e.target.checked)}
                    className="size-4 accent-[var(--color-accent)]"
                  />
                  Se ganó por W.O., sin jugar
                </label>
              )}
            </div>
            <button
              onClick={handleResult}
              disabled={loading}
              className="w-full rounded bg-brand py-2 text-xs font-semibold text-brand-foreground hover:bg-brand/90 disabled:opacity-50"
            >
              {loading ? "Guardando..." : isCompleted ? "Corregir resultado" : "Cargar resultado"}
            </button>
          </div>

          {(error || success) && (
            <p className={`mt-3 rounded px-3 py-2 text-xs ${error ? "bg-loss-soft text-loss" : "bg-win-soft text-win"}`}>
              {error || success}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
