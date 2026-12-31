"use client"

import { useEffect, useRef, useState } from "react"
import { setInterparqueProfile } from "@/app/actions/interparque"
import { ActionButton } from "@/components/admin/action-button"
import { FOCUS } from "@/components/admin/focus"
import { Notice } from "@/components/admin/states"
import { PlayerCombobox, type ComboboxPlayer } from "@/components/admin/PlayerCombobox"
import type { InterparquePlayerRow } from "@/lib/data/interparque"

/**
 * Qué ficha del club es cada jugador de la edición. No se sugiere ninguna: se busca y se elige.
 * `profiles`: las fichas activas.
 */
export function ProfilesForm({ players, profiles }: { players: InterparquePlayerRow[]; profiles: ComboboxPlayer[] }) {
  const names = new Map(profiles.map((p) => [p.id, p.displayName]))
  const used = players.flatMap((p) => (p.player_id ? [p.player_id] : []))
  // El aviso vive acá: al guardar o quitar, la fila se vuelve a armar y cambia de lugar.
  const [feedback, setFeedback] = useState<{ ok: boolean; title: string } | null>(null)
  const feedbackRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (feedback) feedbackRef.current?.focus()
  }, [feedback])

  return (
    <div className="grid gap-3">
      <div ref={feedbackRef} tabIndex={-1} className={`scroll-mt-36 rounded-lg empty:hidden ${FOCUS}`}>
        {feedback && <Notice variant={feedback.ok ? "ok" : "error"} title={feedback.title} />}
      </div>
      <ul role="list" className="divide-y divide-border rounded-lg border border-border bg-card">
        {[...players].sort((a, b) => Number(!!a.player_id) - Number(!!b.player_id)).map((player) => (
          <ProfileRow
            key={`${player.id}-${player.player_id ?? ""}`}
            player={player}
            profiles={profiles}
            used={used}
            current={player.player_id ? (names.get(player.player_id) ?? "una que ya no está activa") : null}
            onSaved={setFeedback}
          />
        ))}
      </ul>
    </div>
  )
}

function ProfileRow({
  player,
  profiles,
  used,
  current,
  onSaved,
}: {
  player: InterparquePlayerRow
  profiles: ComboboxPlayer[]
  used: string[]
  current: string | null
  onSaved: (feedback: { ok: boolean; title: string }) => void
}) {
  const [selected, setSelected] = useState("")
  const name = `${player.first_name} ${player.last_name}`
  const report = (done: string) => (result: { ok: true } | { ok: false; error: string }) =>
    onSaved({ ok: result.ok, title: `${name}: ${result.ok ? done : result.error}` })
  return (
    <li className="grid gap-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] sm:items-start sm:gap-4">
      <div className="min-w-0 sm:pt-2.5">
        <p className="font-medium text-foreground">{name}</p>
        {!current && <p className="text-sm text-muted-foreground">Sin ficha</p>}
      </div>
      {current ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="min-w-0 text-sm text-muted-foreground">
            Ficha: <span className="font-medium text-foreground">{current}</span>
          </p>
          <ActionButton
            label="Quitar ficha"
            about={`de ${name}`}
            pendingLabel="Quitando..."
            variant="outline"
            confirmText="Lo que ganó en esta edición deja de contar para esa ficha hasta que elijas otra."
            run={() => setInterparqueProfile(player.id, null)}
            onResult={report("se quitó la ficha.")}
          />
        </div>
      ) : (
        <div className="flex flex-wrap items-start gap-2">
          <PlayerCombobox
            players={profiles}
            excludeIds={used}
            onChange={setSelected}
            placeholder="Buscar ficha por nombre"
            label={`Ficha de ${name}`}
            inputClassName="h-11 text-base sm:text-sm"
            clearClassName="right-0 flex size-11 items-center justify-center p-0"
          />
          <ActionButton
            label="Guardar"
            about={`la ficha de ${name}`}
            pendingLabel="Guardando..."
            disabled={!selected}
            run={() => setInterparqueProfile(player.id, selected)}
            onResult={report("ficha guardada.")}
          />
        </div>
      )}
    </li>
  )
}
