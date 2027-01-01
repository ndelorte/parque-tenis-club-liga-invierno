"use client"

import { useId, useState } from "react"
import { ImageDown } from "lucide-react"
import { InlineError } from "@/components/admin/states"
import type { StoryFonts } from "@/components/circuito/storyCanvas"
import { Button } from "@/components/ui/button"
import { storyDayLabel, storyFileName, storyPages, storySummary, unconfirmedText, type StoryDay } from "@/lib/circuito/dayStory"
import { downloadBlob } from "./exportBracketImage"
import { renderDayStoryJpeg } from "./exportDayStory"

/** Elegir el día y descargar sus imágenes, de a una: algunos teléfonos bloquean varias descargas juntas. */
export function DayStoryDownload({
  tournament,
  editionSlug,
  days,
  defaultDay,
  fonts,
}: {
  tournament: string
  editionSlug: string
  days: readonly StoryDay[]
  defaultDay: string | null
  fonts: StoryFonts
}) {
  const id = useId()
  const offered = days.filter((d) => d.matches.length > 0)
  const notOffered = days.filter((d) => d.matches.length === 0)
  const [chosen, setChosen] = useState(defaultDay)
  const [busy, setBusy] = useState<number | null>(null)
  const [status, setStatus] = useState("")
  const [error, setError] = useState("")

  // El elegido puede dejar de ofrecerse al actualizarse la página.
  const day = offered.find((d) => d.date === chosen) ?? offered.find((d) => d.date === defaultDay)
  if (!day) {
    return (
      <p className="rounded-lg border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
        {notOffered.length > 0
          ? `No hay partidos confirmados para armar la historia. Con el día cargado hay partidos ${unconfirmedText(notOffered)}. Salen solo los que tienen a los dos jugadores, o a las dos parejas completas, confirmados.`
          : "No hay partidos por jugar con el día cargado. El día, la hora y la sede se cargan en cada categoría."}
      </p>
    )
  }
  const { date, matches } = day
  const pages = storyPages(matches)

  async function download(page: number) {
    if (busy !== null) return
    setBusy(page)
    setError("")
    setStatus("Generando la imagen...")
    const fileName = storyFileName(editionSlug, date, page, pages.length)
    try {
      downloadBlob(
        await renderDayStoryJpeg({ tournament, date, page, pages: pages.length, matches: pages[page - 1], fonts }),
        fileName,
      )
      setStatus(`Imagen generada: ${fileName}`)
    } catch (e) {
      console.error(e)
      setStatus("")
      setError("No se pudo generar la imagen. Revisá la conexión y probá de nuevo.")
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="grid gap-3 rounded-lg border border-border bg-card p-4">
      <p className="text-sm text-muted-foreground">
        Los partidos confirmados de un día, en una imagen para la historia de Instagram. Se descarga y la subís vos: no se publica
        sola.
      </p>
      <div className="min-w-0 sm:max-w-xs">
        <label htmlFor={id} className="mb-1 block text-sm font-semibold text-muted-foreground">
          Día
        </label>
        <select
          id={id}
          value={date}
          disabled={busy !== null}
          aria-describedby={`${id}-total`}
          onChange={(e) => {
            setChosen(e.target.value)
            setStatus("")
            setError("")
          }}
          className="h-11 w-full min-w-0 rounded-md border border-border-strong bg-card px-2.5 text-base text-foreground focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
        >
          {offered.map((d) => (
            <option key={d.date} value={d.date}>
              {storyDayLabel(d.date)}
            </option>
          ))}
        </select>
      </div>
      <div id={`${id}-total`} className="grid gap-1 text-sm">
        {storySummary(day).map((line, i) => (
          <p key={line} className={i ? "text-muted-foreground" : "font-semibold"}>
            {line}
          </p>
        ))}
      </div>
      {notOffered.length > 0 && (
        <p className="text-sm text-muted-foreground">
          Sin partidos confirmados todavía: {notOffered.map((d) => storyDayLabel(d.date)).join(", ")}.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {pages.map((_, i) => (
          // aria-disabled y no disabled: con el teclado, el foco sigue en el botón al terminar.
          <Button
            key={i}
            type="button"
            aria-disabled={busy !== null}
            onClick={() => void download(i + 1)}
            className="min-h-11 flex-1 px-4 font-bold focus-visible:outline-3 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-accent aria-disabled:opacity-50 sm:flex-none"
          >
            <ImageDown className="size-4" aria-hidden />
            {busy === i + 1 ? "Generando..." : pages.length > 1 ? `Descargar ${i + 1} de ${pages.length}` : "Descargar historia"}
            <span className="sr-only">, {storyDayLabel(date)}</span>
          </Button>
        ))}
      </div>
      <p role="status" className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
        {status}
      </p>
      {error && <InlineError>{error}</InlineError>}
    </div>
  )
}
