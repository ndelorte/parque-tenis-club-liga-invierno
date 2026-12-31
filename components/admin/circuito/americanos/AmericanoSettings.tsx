"use client"

import { useId, useState } from "react"
import { setAmericanoCategoriesAction, setAmericanoDateAction } from "@/app/actions/circuito-americanos"
import { useUnsavedWarning } from "@/components/admin/circuito/useUnsavedWarning"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import type { AmericanoCategoryOption } from "@/lib/circuito/americanoPanel"
import { SaveButton } from "./SaveButton"
import { useSave } from "./useSave"

const CARD = "grid gap-4 rounded-lg border border-border bg-card p-4 sm:p-5"

/** Corregir la fecha. Publicado no se puede: cambiaría cuándo suman sus puntos. */
export function DateForm({ americanoId, date: savedDate, published }: { americanoId: string; date: string; published: boolean }) {
  const state = useSave()
  const [date, setDate] = useState(savedDate)
  const unsaved = !published && date !== "" && date !== savedDate
  useUnsavedWarning(unsaved, "La fecha nueva está sin guardar.")
  return (
    <form
      noValidate
      className={CARD}
      onSubmit={(e) => {
        e.preventDefault()
        if (unsaved) void state.save(() => setAmericanoDateAction(americanoId, date))
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="americano-date">Fecha</Label>
        <Input
          id="americano-date"
          type="date"
          min="2027-01-01"
          value={date}
          disabled={published}
          aria-describedby={published ? "americano-date-hint" : undefined}
          onChange={(e) => {
            setDate(e.target.value)
            state.changed()
          }}
          className="min-h-11 max-w-60 border-border-strong text-base"
        />
      </div>
      {published ? (
        <p id="americano-date-hint" className="text-sm text-muted-foreground">
          Ya está publicado: para corregir la fecha, volvé atrás la publicación.
        </p>
      ) : (
        <SaveButton state={state} unsaved={unsaved}>
          Guardar fecha
        </SaveButton>
      )}
    </form>
  )
}

/** Con qué categorías del Circuito se juega. */
export function CategoriesForm({
  americanoId,
  options,
  published,
}: {
  americanoId: string
  options: AmericanoCategoryOption[]
  published: boolean
}) {
  const id = useId()
  const state = useSave()
  const [changed, setChanged] = useState<Record<string, boolean>>({})
  const isSelected = (o: AmericanoCategoryOption) => (o.locked ? o.selected : (changed[o.slug] ?? o.selected))
  const unsaved = options.some((o) => isSelected(o) !== o.selected)
  useUnsavedWarning(unsaved, "Hay categorías sin guardar.")
  return (
    <form
      className={CARD}
      onSubmit={(e) => {
        e.preventDefault()
        const slugs = options.filter(isSelected).map((o) => o.slug)
        if (unsaved) void state.save(() => setAmericanoCategoriesAction(americanoId, slugs))
      }}
    >
      <fieldset className="min-w-0">
        <legend className="mb-1 text-sm text-muted-foreground">
          {published
            ? "Ya está publicado: no se le agregan categorías. Para eso, volvé atrás la publicación."
            : "Marcá con cuáles se juega. Suman en el Ranking y en la Carrera de cada una."}
        </legend>
        <ul role="list" className="grid gap-x-6 sm:grid-cols-2">
          {options.map((o) => (
            <li key={o.slug}>
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 font-semibold has-disabled:cursor-default">
                <input
                  type="checkbox"
                  checked={isSelected(o)}
                  disabled={!!o.locked}
                  aria-describedby={o.locked ? `${id}-${o.slug}` : undefined}
                  onChange={(e) => {
                    setChanged((prev) => ({ ...prev, [o.slug]: e.target.checked }))
                    state.changed()
                  }}
                  className="size-5 shrink-0 accent-[var(--color-brand,currentColor)]"
                />
                <span className="min-w-0">{o.name}</span>
              </label>
              {o.locked && (
                <p id={`${id}-${o.slug}`} className="-mt-1 mb-2 pl-[30px] text-sm text-muted-foreground">
                  {o.locked}
                </p>
              )}
            </li>
          ))}
        </ul>
      </fieldset>
      {options.some((o) => !o.locked) && (
        <SaveButton state={state} unsaved={unsaved}>
          Guardar categorías
        </SaveButton>
      )}
    </form>
  )
}
