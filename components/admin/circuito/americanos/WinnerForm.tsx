"use client"

import { useState } from "react"
import { setAmericanoWinnerAction } from "@/app/actions/circuito-americanos"
import { useUnsavedWarning } from "@/components/admin/circuito/useUnsavedWarning"
import { InlineError } from "@/components/admin/states"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { publishProblem, WINNER_TEAM_MAX } from "@/lib/circuito/americanos"
import { MIGRATION_036_MESSAGE } from "@/lib/circuito/pendingMigrations"
import { PublishResults } from "./PublishResults"
import { SaveButton } from "./SaveButton"
import { useSave } from "./useSave"

/** Resultado del Aniversario: el equipo ganador, escrito a mano. */
export function WinnerForm({
  americanoId,
  date,
  today,
  winnerTeam,
  published,
}: {
  americanoId: string
  date: string
  today: string
  winnerTeam: string | null | undefined // undefined: falta la migración 036
  published: boolean
}) {
  const state = useSave()
  const [name, setName] = useState(winnerTeam ?? "")
  const notPlayed = date > today
  const disabled = notPlayed || winnerTeam === undefined
  const clean = name.trim().replace(/\s+/g, " ") // como lo guarda el servidor
  const unsaved = !disabled && clean !== (winnerTeam ?? "")
  useUnsavedWarning(unsaved, "El equipo ganador está sin guardar.")
  return (
    <>
      <form
        className="grid gap-4 rounded-lg border border-border bg-card p-4 sm:p-5"
        onSubmit={(e) => {
          e.preventDefault()
          if (unsaved) void state.save(() => setAmericanoWinnerAction(americanoId, clean || null))
        }}
      >
        <div className="grid gap-1.5">
          <Label htmlFor="americano-winner">Equipo ganador</Label>
          <Input
            id="americano-winner"
            value={name}
            maxLength={WINNER_TEAM_MAX}
            disabled={disabled}
            aria-describedby="americano-winner-hint"
            onChange={(e) => {
              setName(e.target.value)
              state.changed()
            }}
            className="min-h-11 max-w-xl border-border-strong text-base"
          />
          <p id="americano-winner-hint" className="text-sm text-muted-foreground">
            {notPlayed ? "Se carga desde el día en que se juega." : "Solo el nombre. Vacío, sin ganador."}
          </p>
        </div>
        {winnerTeam === undefined && <InlineError>{MIGRATION_036_MESSAGE}</InlineError>}
        {!disabled && (
          <SaveButton state={state} unsaved={unsaved}>
            Guardar equipo ganador
          </SaveButton>
        )}
      </form>
      <PublishResults
        americanoId={americanoId}
        kind="aniversario"
        published={published}
        problem={
          publishProblem({ kind: "aniversario", date, categories: 0, withResults: 0 }, today) ??
          (unsaved ? "Guardá el equipo ganador antes de publicar." : null)
        }
        warnings={winnerTeam ? [] : ["No está cargado el equipo ganador."]}
      />
    </>
  )
}
