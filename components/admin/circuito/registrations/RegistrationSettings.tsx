"use client"

import Link from "next/link"
import { useState } from "react"
import { Loader2 } from "lucide-react"
import { InlineError } from "@/components/admin/states"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { registrationFormHref } from "@/lib/circuito/openRegistrations"
import { MIGRATION_028_MESSAGE, MIGRATION_031_DATE_MESSAGE } from "@/lib/circuito/pendingMigrations"
import { cn } from "@/lib/utils"
import { registrationActions, type RegistrationEvent } from "./registrationEvent"

interface Props {
  event: RegistrationEvent
  // undefined: falta la migración que crea la columna.
  open: boolean | undefined
  closesOn: string | null | undefined
  finished: boolean
  problem?: string | null // por qué no se puede abrir, además de que haya terminado
}

const COPY = {
  monthly: {
    finished: "El torneo terminó: la web no recibe inscripciones.",
    open: "La web la anuncia y recibe inscripciones hasta que la cierres acá.",
    closed: "Abrila para que la web la anuncie y reciba inscripciones.",
    closesOn: "Solo informa: se muestra en la web y no cierra nada sola. Sin fecha no se muestra nada.",
  },
  americano: {
    finished: "El americano ya está publicado: no recibe inscripciones.",
    open: "Recibe inscripciones hasta que la cierres acá.",
    closed: "Está cerrada: no recibe inscripciones.",
    closesOn: "Solo informa: la inscripción se cierra a mano. Sin fecha no se informa ninguna.",
  },
}

/** Abrir y cerrar la inscripción a mano, y la fecha de cierre, que solo informa. */
export function RegistrationSettings({ event, open, closesOn, finished, problem = null }: Props) {
  const actions = registrationActions(event)
  const copy = COPY[event.type]
  const [date, setDate] = useState(closesOn ?? "")
  const [busy, setBusy] = useState<"open" | "date" | null>(null)
  const [error, setError] = useState<{ about: "open" | "date"; text: string } | null>(null)
  const [saved, setSaved] = useState(false)

  // Los botones usan `aria-disabled` y no `disabled`: si no, al guardar pierden el foco.
  async function run(about: "open" | "date", action: () => ReturnType<typeof actions.setOpen>) {
    if (busy) return
    setBusy(about)
    setError(null)
    setSaved(false)
    const result = await action().catch(() => ({ ok: false as const, error: "No se pudo guardar el cambio. Probá de nuevo." }))
    setBusy(null)
    if (!result.ok) setError({ about, text: result.error })
    else if (about === "date") setSaved(true)
  }

  const isOpen = open === true
  const accepting = isOpen && !finished
  const canToggle = isOpen || (!finished && !problem)
  const dateChanged = date !== (closesOn ?? "")
  return (
    <Card>
      <CardHeader className="p-4 sm:p-5">
        <CardTitle className="flex flex-wrap items-center gap-3 text-lg">
          Inscripción online
          <span
            className={cn(
              "rounded-full px-2.5 py-1 font-sans text-xs font-bold",
              accepting ? "bg-win-soft text-foreground" : "bg-muted text-foreground",
            )}
          >
            {accepting ? "Abierta" : "Cerrada"}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-5 p-4 pt-0 sm:p-5 sm:pt-0 md:grid-cols-2">
        <div className="grid content-start gap-2">
          <p className="text-sm text-muted-foreground">
            {finished
              ? copy.finished
              : isOpen
                ? copy.open
                : (problem ?? copy.closed)}
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button
              type="button"
              variant={isOpen ? "outline" : "default"}
              disabled={open === undefined}
              aria-disabled={busy !== null || !canToggle}
              onClick={() => canToggle && void run("open", () => actions.setOpen(!isOpen))}
              className="min-h-11 px-5 font-bold aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
            >
              {busy === "open" && <Loader2 className="animate-spin" size={16} aria-hidden />}
              {isOpen ? "Cerrar la inscripción" : "Abrir la inscripción"}
            </Button>
            {accepting && event.type === "monthly" && (
              <Link
                href={registrationFormHref(event.slug)}
                className="inline-flex min-h-11 items-center font-semibold text-accent underline underline-offset-4"
              >
                Ver el formulario
              </Link>
            )}
          </div>
          {open === undefined && <InlineError>{MIGRATION_028_MESSAGE}</InlineError>}
          {error?.about === "open" && <InlineError>{error.text}</InlineError>}
        </div>

        <form
          noValidate
          className="grid content-start gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (dateChanged) void run("date", () => actions.setClosesOn(date || null))
          }}
        >
          <Label htmlFor="circuito-registration-closes">Fecha de cierre (opcional)</Label>
          <div className="flex flex-wrap items-center gap-3">
            <Input
              id="circuito-registration-closes"
              type="date"
              value={date}
              disabled={closesOn === undefined}
              aria-describedby="circuito-registration-closes-hint"
              onChange={(e) => {
                setDate(e.target.value)
                setSaved(false)
              }}
              className="min-h-11 w-auto min-w-44 flex-1 border-border-strong text-base"
            />
            <Button
              type="submit"
              variant="outline"
              disabled={closesOn === undefined}
              aria-disabled={busy !== null || !dateChanged}
              className="min-h-11 border-border-strong px-5 font-bold aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
            >
              {busy === "date" && <Loader2 className="animate-spin" size={16} aria-hidden />}
              Guardar fecha
            </Button>
            <p role="status" className="text-sm font-semibold empty:hidden">
              {saved && "Guardada"}
            </p>
          </div>
          <p id="circuito-registration-closes-hint" className="text-sm text-muted-foreground">
            {copy.closesOn}
          </p>
          {closesOn === undefined && <InlineError>{MIGRATION_031_DATE_MESSAGE}</InlineError>}
          {error?.about === "date" && <InlineError>{error.text}</InlineError>}
        </form>
      </CardContent>
    </Card>
  )
}
