"use client"

import { startTransition, useState } from "react"
import { ChevronDown } from "lucide-react"
import { saveCircuitoSchedulesAction } from "@/app/actions/circuito"
import { InlineError } from "@/components/admin/states"
import { Button } from "@/components/ui/button"
import {
  fieldsError,
  pendingLabel,
  sameFields,
  SAVE_FAILED,
  toInput,
  type ScheduleFields as Fields,
  type ScheduleGroup,
} from "@/lib/circuito/scheduleEditor"
import type { Venue } from "@/lib/circuito/venues"
import { cn } from "@/lib/utils"
import { ScheduleFields } from "./ScheduleFields"
import { useUnsavedWarning } from "./useUnsavedWarning"

/** Carga de muchos partidos seguidos: se guardan todos juntos, con una barra fija que dice cuántos faltan. */
export function ScheduleEditor({
  groups,
  venues,
  editionSlug,
  categorySlug,
}: {
  groups: ScheduleGroup[]
  venues: readonly Venue[]
  editionSlug: string
  categorySlug: string
}) {
  // Solo lo que se tocó. Un cambio está pendiente mientras difiera de lo guardado: si un
  // guardado falla a medias, quedan pendientes los que faltan.
  const [edits, setEdits] = useState<Record<string, Fields>>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [done, setDone] = useState(false)

  const matches = groups.flatMap((g) => g.matches)
  const pending = matches.filter((m) => edits[m.id] && !sameFields(edits[m.id], m.saved))
  // Con el cuadro o el repechaje rehecho, los partidos son otros.
  const orphans = Object.keys(edits).filter((id) => !matches.some((m) => m.id === id)).length
  useUnsavedWarning(pending.length > 0)

  function edit(id: string, next: Fields) {
    setEdits((prev) => ({ ...prev, [id]: next }))
    setDone(false)
    setError("")
  }

  async function save() {
    const invalid = pending.map((m) => fieldsError(edits[m.id])).find(Boolean)
    if (invalid) {
      setError(invalid)
      return
    }
    setSaving(true)
    setError("")
    const result = await saveCircuitoSchedulesAction(
      pending.map((m) => toInput(m.id, edits[m.id])),
      editionSlug,
      categorySlug,
    ).catch(() => ({ ok: false as const, error: SAVE_FAILED }))
    setSaving(false)
    setDone(result.ok)
    if (!result.ok) setError(result.error)
    // En una transición: los campos se vacían junto con la página ya actualizada.
    else startTransition(() => setEdits({}))
  }

  return (
    <div className="grid gap-3">
      {groups.map((group, i) => {
        const pendingHere = group.matches.filter((m) => pending.includes(m)).length
        const playable = group.matches.filter((m) => !m.freePass)
        const scheduled = playable.filter((m) => m.saved.date).length
        const freePasses = group.matches.length - playable.length
        return (
          <details key={group.label} open={i === 0} className="group rounded-lg border border-border bg-card">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2.5 focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-accent [&::-webkit-details-marker]:hidden">
              <span className="min-w-0">
                <span className="block font-bold">{group.label}</span>
                <span className="block text-sm text-muted-foreground">
                  {scheduled} de {playable.length} con día
                  {freePasses > 0 && ` · ${freePasses === 1 ? "1 pase libre" : `${freePasses} pases libres`} con algo cargado`}
                  {pendingHere > 0 && <strong className="text-foreground"> · {pendingHere} sin guardar</strong>}
                </span>
              </span>
              <ChevronDown className="size-5 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden />
            </summary>
            <ul role="list" className="divide-y divide-border border-t border-border">
              {group.matches.map((match, n) => (
                <li key={match.id} className={cn("px-4 py-3", pending.includes(match) && "bg-pending-soft")}>
                  <p className="mb-2 font-semibold [overflow-wrap:anywhere]">
                    {match.title}
                    <span className="block text-sm font-normal text-muted-foreground">
                      {[
                        group.matches.length > 1 && `Partido ${n + 1}`,
                        match.played && "Jugado",
                        match.freePass && "Pase libre, no se juega: vacialo",
                        pending.includes(match) && "Sin guardar",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </p>
                  <ScheduleFields
                    matchTitle={match.title}
                    value={edits[match.id] ?? match.saved}
                    venues={venues}
                    disabled={saving}
                    onChange={(next) => edit(match.id, next)}
                  />
                </li>
              ))}
            </ul>
          </details>
        )
      })}

      {/* z-20: debajo de la cabecera del panel y de los diálogos. */}
      <div className="sticky bottom-0 z-20 grid gap-2 rounded-t-lg border border-border-strong bg-card px-4 py-3 shadow-md">
        {error && <InlineError>{error}</InlineError>}
        {orphans > 0 && (
          <InlineError>
            {orphans === 1 ? "Un cambio era de un partido que ya no existe" : `${orphans} cambios eran de partidos que ya no existen`}: el
            cuadro se volvió a armar y hay que cargarlos de nuevo.
          </InlineError>
        )}
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <p role="status" className="text-sm font-semibold">
            {done && pending.length === 0 ? "Guardado" : pendingLabel(pending.length)}
          </p>
          <div className="flex gap-2">
            {pending.length > 0 && (
              <Button
                type="button"
                variant="outline"
                disabled={saving}
                onClick={() => {
                  if (!window.confirm(`${pendingLabel(pending.length)}. ¿Descartarlos?`)) return
                  setEdits({})
                  setError("")
                }}
                className="min-h-11 border-border-strong px-4 font-bold"
              >
                Descartar
              </Button>
            )}
            <Button type="button" disabled={saving || pending.length === 0} onClick={() => void save()} className="min-h-11 px-5 font-bold">
              {saving ? "Guardando..." : "Guardar cambios"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
