"use client"

import { useId } from "react"
import { InlineError } from "@/components/admin/states"
import { Button } from "@/components/ui/button"
import { TIME_WITHOUT_DAY } from "@/lib/circuito/matchSchedule"
import { EMPTY_FIELDS, isTimeWithoutDay, sameFields, type ScheduleFields as Fields } from "@/lib/circuito/scheduleEditor"
import type { Venue } from "@/lib/circuito/venues"

const LABEL = "mb-1 block text-sm font-semibold text-muted-foreground"
// scroll-mb: al enfocar un campo, la barra fija de guardar no lo tapa.
const FIELD =
  "h-11 w-full min-w-0 scroll-mb-32 rounded-md border border-border-strong bg-card px-2.5 text-base text-foreground focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"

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
  return (
    <div className="@container grid gap-2">
      <div className="grid grid-cols-2 gap-2 @xl:grid-cols-[1fr_1fr_1.3fr_auto]">
        <div className="min-w-0">
          <label htmlFor={`${id}-date`} className={LABEL}>
            Día<span className="sr-only"> de {matchTitle}</span>
          </label>
          <input
            id={`${id}-date`}
            type="date"
            value={value.date}
            disabled={disabled}
            onChange={(e) => onChange({ ...value, date: e.target.value })}
            className={FIELD}
          />
        </div>
        <div className="min-w-0">
          <label htmlFor={`${id}-time`} className={LABEL}>
            Hora<span className="sr-only"> de {matchTitle}</span>
          </label>
          <input
            id={`${id}-time`}
            type="time"
            value={value.time}
            disabled={disabled}
            onChange={(e) => onChange({ ...value, time: e.target.value })}
            className={FIELD}
          />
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
          className="min-h-11 self-end border-border-strong px-4"
        >
          Vaciar<span className="sr-only"> día, hora y sede de {matchTitle}</span>
        </Button>
      </div>
      {isTimeWithoutDay(value) && <InlineError>{TIME_WITHOUT_DAY}</InlineError>}
    </div>
  )
}
