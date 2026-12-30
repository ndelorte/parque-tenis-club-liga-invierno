"use client"

import { useEffect, useId, useRef, useState } from "react"
import { AlertCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { choiceForTie, setPick, type SeedChoice, type SeedTie } from "@/lib/circuito/drawSeeding"

// Elegir preclasificados cuando el Ranking no alcanza (S2): dos o más comparten un
// puesto, o nadie de la categoría tiene puntos.

/** Un desplegable por lugar, en orden. `growing`: aparecen de a uno, porque son optativos. */
export function SeedSelects({
  firstSeed,
  labelOf = (seed) => `Preclasificado ${seed}`,
  slots,
  entrants,
  picked,
  onChange,
  disabled,
  growing = false,
}: {
  firstSeed: number
  labelOf?: (place: number) => string
  slots: number
  entrants: SeedTie["entrants"]
  picked: string[]
  onChange: (picked: string[]) => void
  disabled: boolean
  growing?: boolean
}) {
  const id = useId()
  const shown = growing ? Math.min(slots, picked.length + 1) : slots
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {Array.from({ length: shown }, (_, i) => (
        <div key={i} className="grid min-w-0 gap-1">
          <label htmlFor={`${id}-${i}`} className="text-sm font-semibold">
            {labelOf(firstSeed + i)}
          </label>
          <select
            id={`${id}-${i}`}
            value={picked[i] ?? ""}
            disabled={disabled || i > picked.length}
            onChange={(e) => onChange(setPick(picked, i, e.target.value))}
            className="h-11 w-full min-w-0 rounded-md border border-border-strong bg-card px-3 text-base focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
          >
            <option value="">{growing ? "Sin elegir" : "Elegí quién"}</option>
            {entrants
              .filter((e) => !picked.slice(0, i).includes(e.id))
              .map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
          </select>
        </div>
      ))}
    </div>
  )
}

/** Empates sin resolver: hasta elegir no se sortea ni se cambia nada. Toma el foco al aparecer. */
export function SeedTiePicker({
  title,
  ties,
  submitLabel,
  busy,
  onSubmit,
  onCancel,
}: {
  title: string
  ties: SeedTie[]
  submitLabel: string
  busy: boolean
  onSubmit: (choices: SeedChoice[]) => void
  onCancel: () => void
}) {
  const [picks, setPicks] = useState<string[][]>(() => ties.map(() => []))
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => ref.current?.focus(), [])
  const choices = ties.map((tie, i) => choiceForTie(tie, picks[i]))

  return (
    <div
      ref={ref}
      role="group"
      aria-label={title}
      tabIndex={-1}
      className="grid scroll-mt-40 gap-4 rounded-lg border-l-4 border-pending bg-pending-soft p-4 text-foreground focus-visible:outline-3 focus-visible:outline-accent"
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 size-5 shrink-0" aria-hidden />
        <div>
          <p className="font-bold">{title}</p>
          <p className="text-sm">No se cambió nada. Elegí quién va antes para seguir.</p>
        </div>
      </div>
      {ties.map((tie, i) => (
        <div key={tie.position} className="grid gap-2">
          <p className="text-sm">
            Comparten el puesto {tie.position} del Ranking:{" "}
            <span className="font-semibold [overflow-wrap:anywhere]">{tie.entrants.map((e) => e.name).join(", ")}</span>.
            {tie.slots < tie.entrants.length &&
              ` Son ${tie.entrants.length} y ${tie.slots === 1 ? "queda 1 lugar" : `quedan ${tie.slots} lugares`} de preclasificado.`}
          </p>
          <SeedSelects
            firstSeed={tie.firstSeed}
            slots={tie.slots}
            entrants={tie.entrants}
            picked={choices[i]?.picked ?? picks[i]}
            onChange={(next) => setPicks((prev) => prev.map((p, j) => (j === i ? next : p)))}
            disabled={busy}
          />
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          disabled={busy || choices.some((c) => !c)}
          onClick={() => onSubmit(choices.filter((c) => c !== null))}
          className="min-h-11 px-5 font-bold"
        >
          {submitLabel}
        </Button>
        <Button type="button" variant="outline" disabled={busy} onClick={onCancel} className="min-h-11 border-border-strong px-5 font-bold">
          Cancelar
        </Button>
      </div>
    </div>
  )
}
