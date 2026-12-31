"use client"

import { useEffect, useId, useRef, useState, type KeyboardEvent, type SyntheticEvent } from "react"
import { InlineError } from "@/components/admin/states"
import { Button } from "@/components/ui/button"
import { EMPTY_FIELDS, fieldsError, sameFields, type ScheduleFields as Fields } from "@/lib/circuito/scheduleEditor"
import type { Venue } from "@/lib/circuito/venues"

const LABEL = "mb-1 block text-sm font-semibold text-muted-foreground"
// scroll-mt y scroll-mb: al enfocar un campo no lo tapan la cabecera ni la barra fija de guardar.
const FIELD =
  "h-11 w-full min-w-0 scroll-mb-32 scroll-mt-44 rounded-md border border-border-strong bg-card px-2.5 text-base text-foreground focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60 md:scroll-mt-32"

/** Día, hora y sede de un partido del Circuito. */
export function ScheduleFields({
  matchTitle,
  value,
  venues,
  onChange,
  disabled,
}: {
  matchTitle: string // para quien no ve a qué partido corresponde cada campo
  value: Fields
  venues: readonly Venue[]
  onChange: (next: Fields) => void
  disabled?: boolean
}) {
  const id = useId()
  const [typing, setTyping] = useState<"date" | "time" | null>(null)
  const dateRef = useRef<HTMLInputElement>(null)
  const timeRef = useRef<HTMLInputElement>(null)
  const { date: dateIncomplete = false, time: timeIncomplete = false } = value.incomplete ?? {}

  // Al vaciar o descartar, lo escrito a medias sigue en pantalla: para React el campo ya estaba vacío.
  useEffect(() => {
    if (!dateIncomplete && dateRef.current?.validity.badInput) dateRef.current.value = ""
  }, [dateIncomplete])
  useEffect(() => {
    if (!timeIncomplete && timeRef.current?.validity.badInput) timeRef.current.value = ""
  }, [timeIncomplete])

  // Escribir una fecha a medias no dispara onChange: se mira también al soltar cada tecla y al salir.
  function read(field: "date" | "time", { currentTarget }: SyntheticEvent<HTMLInputElement>) {
    const next = {
      ...value,
      [field]: currentTarget.value,
      incomplete: { ...value.incomplete, [field]: currentTarget.validity.badInput },
    }
    if (!sameFields(next, value)) onChange(next)
  }
  const inputProps = (field: "date" | "time") => ({
    id: `${id}-${field}`,
    type: field,
    value: value[field],
    disabled,
    onChange: (e: SyntheticEvent<HTMLInputElement>) => read(field, e),
    onKeyUp: (e: KeyboardEvent<HTMLInputElement>) => {
      // Al llegar con Tab, el navegador enfoca el día o la hora de adentro y no mira los márgenes del campo.
      if (e.key === "Tab") e.currentTarget.scrollIntoView({ block: "nearest" })
      read(field, e)
    },
    onFocus: () => setTyping(field),
    onBlur: (e: SyntheticEvent<HTMLInputElement>) => {
      setTyping(null)
      read(field, e)
    },
    className: FIELD,
  })

  // Lo que se está escribiendo todavía no es un error.
  const error = typing && value.incomplete?.[typing] ? null : fieldsError(value)

  return (
    <div className="@container grid gap-2">
      <div className="grid grid-cols-2 gap-2 @xl:grid-cols-[1fr_1fr_1.3fr_auto]">
        <div className="min-w-0">
          <label htmlFor={`${id}-date`} className={LABEL}>
            Día<span className="sr-only"> de {matchTitle}</span>
          </label>
          <input ref={dateRef} {...inputProps("date")} />
        </div>
        <div className="min-w-0">
          <label htmlFor={`${id}-time`} className={LABEL}>
            Hora<span className="sr-only"> de {matchTitle}</span>
          </label>
          <input ref={timeRef} {...inputProps("time")} />
        </div>
        <div className="min-w-0">
          <label htmlFor={`${id}-venue`} className={LABEL}>
            Sede<span className="sr-only"> de {matchTitle}</span>
          </label>
          <select
            id={`${id}-venue`}
            value={value.venueId}
            disabled={disabled || venues.length < 2}
            onChange={(e) => onChange({ ...value, venueId: e.target.value })}
            className={FIELD}
          >
            {venues.map((venue) => (
              <option key={venue.id} value={venue.id}>
                {venue.name}
              </option>
            ))}
          </select>
        </div>
        <Button
          type="button"
          variant="outline"
          disabled={disabled || sameFields(value, EMPTY_FIELDS)}
          onClick={() => onChange(EMPTY_FIELDS)}
          className="min-h-11 scroll-mb-32 scroll-mt-44 self-end border-border-strong px-4 md:scroll-mt-32"
        >
          Vaciar<span className="sr-only"> día, hora y sede de {matchTitle}</span>
        </Button>
      </div>
      {error && <InlineError>{error}</InlineError>}
    </div>
  )
}
