"use client"

import { useState, useTransition, useEffect, useRef } from "react"
import {
  CalendarDays,
  Clock,
  Save,
  Check,
  RotateCcw,
  CalendarClock,
  Loader2,
} from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { cn } from "@/lib/utils"
import {
  type CategoryForAdmin,
  type RoundForAdmin,
  getRoundsForAdmin,
  updateSeriesSchedule,
} from "@/app/actions/admin"
import { formatDate } from "@/lib/utils"
import { MatchSheetButton } from "@/components/admin/fixture/MatchSheetButton"
import { ActionErrorMessage, Notice } from "@/components/admin/states"
import {
  confirmLeaveMessage,
  countPending,
  isDraftDirty,
  pendingLabel,
  summarizeSave,
  type SaveOutcome,
} from "@/lib/liga/fixture/pendingChanges"
import { FixtureGenerator, FixtureReset } from "@/components/admin/fixture-generator"
import { getFixtureGeneratorState, type FixtureGeneratorState } from "@/app/actions/liga-fixture"

type FixtureDraft = {
  seriesId: string
  roundName: string
  roundNumber: number
  homeTeamName: string
  awayTeamName: string
  date: string
  time: string
  // Lo que está guardado (para saber qué cambió) y el día/hora original
  // (para saber si se reprogramó). Vacío = todavía sin cargar.
  savedDate: string
  savedTime: string
  originalDate: string
  originalTime: string
  status: string
}

// La base devuelve la hora como "20:00:00"; el campo de hora usa "20:00".
function toTimeInput(time: string | null): string {
  return time ? time.slice(0, 5) : ""
}

function roundsToFixture(rounds: RoundForAdmin[]): FixtureDraft[] {
  const items: FixtureDraft[] = []
  for (const round of rounds) {
    for (const s of round.series) {
      items.push({
        seriesId: s.id,
        roundName: round.name,
        roundNumber: round.roundNumber,
        homeTeamName: s.homeTeam.name,
        awayTeamName: s.awayTeam.name,
        // Sin día ni hora no se inventa ninguno: el campo queda vacío.
        date: s.scheduledDate ?? "",
        time: toTimeInput(s.scheduledTime),
        savedDate: s.scheduledDate ?? "",
        savedTime: toTimeInput(s.scheduledTime),
        originalDate: s.originalScheduledDate ?? s.scheduledDate ?? "",
        originalTime: toTimeInput(s.originalScheduledTime ?? s.scheduledTime),
        status: s.status,
      })
    }
  }
  return items
}

const TIME_WITHOUT_DAY = "Para cargar una hora hace falta el día."

function hasTimeWithoutDay(d: { date: string; time: string }): boolean {
  return !!d.time && !d.date
}

export function FixtureManager({ categories }: { categories: CategoryForAdmin[] }) {
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "")
  const [drafts, setDrafts] = useState<FixtureDraft[]>([])
  const [isPending, startTransition] = useTransition()
  const [saving, setSaving] = useState(false)
  const [savedAt, setSavedAt] = useState<string | null>(null)
  // Error del último guardado; se muestra en la barra fija.
  const [error, setError] = useState<string | null>(null)
  const [generator, setGenerator] = useState<FixtureGeneratorState | null>(null)
  const [generatorError, setGeneratorError] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ message: string; warning?: string } | null>(null)

  // Última categoría pedida: una respuesta vieja (de otra categoría) se descarta.
  const requestedCategory = useRef(categoryId)
  // Categoría a la que corresponde lo que hay en pantalla (series y generador).
  const [loadedFor, setLoadedFor] = useState<string | null>(null)

  function loadData(catId: string) {
    requestedCategory.current = catId
    setError(null)
    // Mientras llega la respuesta no queda en pantalla el estado de otra categoría.
    setGenerator(null)
    setGeneratorError(null)
    setDrafts([])
    setLoadedFor(null)
    startTransition(async () => {
      const [rounds, genState] = await Promise.all([getRoundsForAdmin(catId), getFixtureGeneratorState(catId)])
      if (requestedCategory.current !== catId) return
      setDrafts(roundsToFixture(rounds))
      setLoadedFor(catId)
      if (genState.success) {
        setGenerator(genState.state)
        setGeneratorError(null)
      } else {
        setGenerator(null)
        setGeneratorError(genState.error)
      }
    })
  }

  // Tras generar o borrar el fixture: se muestra el aviso y se recarga todo.
  function afterFixtureChange(message: string, warning?: string) {
    // Si mientras tanto se eligió otra categoría, esa ya se está cargando: ni
    // aviso de la anterior ni recarga con la categoría vieja.
    if (requestedCategory.current !== categoryId) return
    setNotice({ message, warning })
    loadData(categoryId)
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (categoryId) loadData(categoryId)
  }, [categoryId])

  function update(seriesId: string, patch: Partial<FixtureDraft>) {
    setDrafts((prev) => prev.map((d) => (d.seriesId === seriesId ? { ...d, ...patch } : d)))
    setSavedAt(null)
  }

  function reset(seriesId: string) {
    setDrafts((prev) =>
      prev.map((d) =>
        d.seriesId === seriesId ? { ...d, date: d.originalDate, time: d.originalTime } : d,
      ),
    )
    setSavedAt(null)
  }

  const pendingCount = countPending(drafts)

  // Cerrar o recargar la pestaña con series sin guardar.
  useEffect(() => {
    if (pendingCount === 0) return
    function onBeforeUnload(e: BeforeUnloadEvent) {
      e.preventDefault()
      e.returnValue = ""
    }
    window.addEventListener("beforeunload", onBeforeUnload)
    return () => window.removeEventListener("beforeunload", onBeforeUnload)
  }, [pendingCount])

  async function save() {
    setSaving(true)
    setError(null)

    const dirty = drafts.filter(isDraftDirty)
    // Una hora sin día no se guarda: esa serie sigue pendiente.
    const skipped = dirty.filter(hasTimeWithoutDay)
    const changed = dirty.filter((d) => !hasTimeWithoutDay(d))
    if (skipped.length > 0) setError(TIME_WITHOUT_DAY)

    const outcomes: SaveOutcome[] = await Promise.all(
      changed.map(async (d) => {
        const label = `${d.homeTeamName} vs ${d.awayTeamName}`
        try {
          const r = await updateSeriesSchedule(d.seriesId, d.date, d.time)
          return { seriesId: d.seriesId, label, success: r.success, error: r.error ?? "Error al guardar" }
        } catch (e) {
          console.error("No se pudo guardar el día y la hora de una serie del fixture", e)
          return { seriesId: d.seriesId, label, success: false, error: "No se pudo guardar. Revisá la conexión y probá de nuevo." }
        }
      }),
    )

    setSaving(false)
    if (changed.length === 0) return
    const summary = summarizeSave(outcomes)
    // Se cambió de categoría durante el guardado: la nueva ya se está cargando.
    // Un guardado con fallas se avisa igual; lo demás no hace falta.
    if (requestedCategory.current !== categoryId) {
      if (summary.message) setError(summary.message)
      return
    }
    if (summary.allSaved && skipped.length === 0) {
      setSavedAt(
        new Date().toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" }),
      )
      loadData(categoryId)
      return
    }
    // Guardado parcial: no se recarga (se perdería lo tipeado). Las series que
    // se guardaron pasan a "sin cambios"; las que fallaron siguen pendientes.
    const saved = new Set(summary.savedIds)
    const sent = new Map(changed.map((d) => [d.seriesId, d]))
    setDrafts((prev) =>
      prev.map((d) => {
        const was = saved.has(d.seriesId) ? sent.get(d.seriesId) : undefined
        return was ? { ...d, savedDate: was.date, savedTime: was.time } : d
      }),
    )
    setError(summary.message ?? (skipped.length > 0 ? TIME_WITHOUT_DAY : null))
  }

  function changeCategory(next: string) {
    if (next === categoryId) return
    const name = categories.find((c) => c.id === categoryId)?.name ?? "esta categoría"
    if (pendingCount > 0 && !window.confirm(confirmLeaveMessage(pendingCount, name))) return
    setCategoryId(next)
    setSavedAt(null)
    setNotice(null)
  }

  // Pendientes primero; con día, por día; sin día al final, en orden de jornada.
  const sorted = [...drafts].sort((a, b) => {
    const aUpcoming = a.status !== "completed" && a.status !== "walkover"
    const bUpcoming = b.status !== "completed" && b.status !== "walkover"
    if (aUpcoming !== bUpcoming) return aUpcoming ? -1 : 1
    if (!!a.date !== !!b.date) return a.date ? -1 : 1
    return a.date.localeCompare(b.date) || a.roundNumber - b.roundNumber
  })

  // Solo se muestra algo cuando lo cargado es de la categoría elegida.
  const ready = !categoryId || (!isPending && loadedFor === categoryId)
  const showGenerator = ready && generator !== null && !generator.hasRegularFixture

  return (
    <div className="space-y-5">
      <Card className="border-t-4 border-t-winter">
        <CardContent className="py-4">
          <div className="w-full sm:max-w-xs">
            <Label htmlFor="fixture-category" className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Categoría
            </Label>
            <Select
              value={categoryId}
              onValueChange={(v) => {
                if (v) changeCategory(v)
              }}
            >
              <SelectTrigger id="fixture-category" className="h-11 w-full border-border-strong">
                <SelectValue placeholder="Seleccioná una categoría">
                  {categories.find((c) => c.id === categoryId)?.name}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {categories.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {notice && (
        <div className="space-y-3">
          <Notice variant="ok" title={notice.message} />
          {notice.warning && <Notice variant="error" title="Revisá esto">{notice.warning}</Notice>}
        </div>
      )}

      {generatorError && ready && (
        <Notice variant="error" title="No se pudo revisar el fixture de la categoría">
          {generatorError}
        </Notice>
      )}

      {showGenerator && generator && (
        <FixtureGenerator
          key={`generator-${categoryId}:${generator.teams.map((t) => t.id).join(",")}`}
          categoryId={categoryId}
          state={generator}
          onDone={afterFixtureChange}
        />
      )}

      {!ready ? (
        <div className="flex items-center justify-center py-8" role="status" aria-label="Cargando">
          <Loader2 className="size-6 animate-spin text-muted-foreground" aria-hidden />
        </div>
      ) : (
        // pb: la barra fija de abajo no tapa la última tarjeta.
        <div className={cn("space-y-3", sorted.length > 0 && "pb-24")}>
          {sorted.length > 0 && (
            <h2 className="font-heading text-lg font-bold text-foreground">
              Series de {categories.find((c) => c.id === categoryId)?.name}
            </h2>
          )}
          {sorted.map((m) => {
            const moved = m.originalDate !== "" && m.date !== m.originalDate
            // El día o la hora difieren de los originales.
            const canRestore = m.originalDate !== "" && (moved || m.time !== m.originalTime)
            const isCompleted = m.status === "completed" || m.status === "walkover"
            return (
              <Card
                key={m.seriesId}
                className={cn(
                  "overflow-hidden border-l-4",
                  !isCompleted ? "border-l-winter" : "border-l-muted",
                )}
              >
                <CardContent className="flex flex-col gap-4 py-4 lg:flex-row lg:items-end lg:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        className={cn(
                          !isCompleted
                            ? "bg-brand text-brand-foreground hover:bg-brand"
                            : "bg-secondary text-secondary-foreground hover:bg-secondary",
                        )}
                      >
                        {m.roundName}
                      </Badge>
                      {isCompleted && (
                        <span className="text-xs font-medium text-muted-foreground">
                          Jugada
                        </span>
                      )}
                      {moved && (
                        <Badge className="gap-1 bg-accent text-accent-foreground hover:bg-accent">
                          <CalendarClock className="size-3" aria-hidden />
                          Reprogramada
                        </Badge>
                      )}
                    </div>
                    <p className="mt-2 font-heading text-base font-bold text-foreground">
                      {m.homeTeamName}{" "}
                      <span className="text-muted-foreground">vs</span>{" "}
                      {m.awayTeamName}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {m.date
                        ? `Día actual: ${formatDate(m.date, { time: m.time || undefined })}`
                        : "Sin día: cargá el día y la hora"}
                      {moved && (
                        <span className="text-accent">
                          {" "}
                          (antes {formatDate(m.originalDate)})
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-end gap-3">
                    <div>
                      <Label htmlFor={`fixture-day-${m.seriesId}`} className="mb-1.5 flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        <CalendarDays className="size-3.5" aria-hidden />
                        Día
                      </Label>
                      <Input
                        id={`fixture-day-${m.seriesId}`}
                        type="date"
                        value={m.date}
                        onChange={(e) => update(m.seriesId, { date: e.target.value })}
                        aria-label={`Día de ${m.homeTeamName} vs ${m.awayTeamName}`}
                        className="h-11 w-[10.5rem] scroll-mb-32 border-border-strong"
                      />
                    </div>
                    <div>
                      <Label htmlFor={`fixture-time-${m.seriesId}`} className="mb-1.5 flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        <Clock className="size-3.5" aria-hidden />
                        Hora
                      </Label>
                      <Input
                        id={`fixture-time-${m.seriesId}`}
                        type="time"
                        value={m.time}
                        onChange={(e) => update(m.seriesId, { time: e.target.value })}
                        aria-label={`Hora de ${m.homeTeamName} vs ${m.awayTeamName}`}
                        className="h-11 w-36 scroll-mb-32 border-border-strong"
                      />
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => reset(m.seriesId)}
                      disabled={!canRestore}
                      aria-label={`Restaurar día y hora originales de ${m.homeTeamName} vs ${m.awayTeamName}`}
                      className="size-11 shrink-0 text-muted-foreground hover:bg-secondary disabled:opacity-40"
                    >
                      <RotateCcw className="size-4" aria-hidden />
                    </Button>
                    <MatchSheetButton seriesId={m.seriesId} />
                    {hasTimeWithoutDay(m) && (
                      <p className="basis-full text-xs font-semibold text-loss">{TIME_WITHOUT_DAY}</p>
                    )}
                  </div>
                </CardContent>
              </Card>
            )
          })}
          {sorted.length === 0 && !showGenerator && (
            <p className="text-sm text-muted-foreground">
              No hay series para esta categoría.
            </p>
          )}
        </div>
      )}

      {ready && generator?.hasRegularFixture && (
        <FixtureReset key={`reset-${categoryId}`} categoryId={categoryId} state={generator} onDone={afterFixtureChange} />
      )}

      {sorted.length > 0 && (
        <div className="sticky bottom-4 z-10 space-y-2 rounded-2xl border border-border bg-card/95 p-3 shadow-lg backdrop-blur">
          {error && <ActionErrorMessage message={error} />}
          <div className="flex items-center justify-between gap-3">
            {pendingCount === 0 && savedAt ? (
              <Badge className="gap-1 bg-primary text-primary-foreground hover:bg-primary">
                <Check className="size-3.5" aria-hidden />
                Guardado {savedAt}
              </Badge>
            ) : (
              <span role="status" className="text-sm text-muted-foreground">
                {pendingLabel(pendingCount)}
              </span>
            )}
            <Button
              onClick={save}
              disabled={isPending || saving || pendingCount === 0}
              className="h-11 bg-primary text-primary-foreground hover:bg-primary/90"
            >
              {saving ? (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              ) : (
                <Save className="size-4" aria-hidden />
              )}
              Guardar fixture
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
