"use client"

import { useState, useTransition, useEffect, useMemo, useRef, useCallback, useId, type ReactNode } from "react"
import {
  Trophy,
  Save,
  Check,
  ShieldAlert,
  MapPin,
  Loader2,
  CalendarDays,
  Clock,
  Plus,
  TriangleAlert,
  Info,
} from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { Separator } from "@/components/ui/separator"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { cn } from "@/lib/utils"
import { ActionErrorMessage, EmptyState, InlineError, Notice, SelectPlaceholder } from "@/components/admin/states"
import {
  type CategoryForAdmin,
  type PlayoffSeriesForAdmin,
  type TeamForAdmin,
  type CourtInput,
  type PlayerInfo,
  getStandingsForAdmin,
  getRoundsForAdmin,
  getPlayoffSeriesForAdmin,
  getTeamsForAdmin,
  createQuarterFinalSeries,
  saveSeriesResult,
  updateSeriesSchedule,
  upsertPlayoffSeries,
  setCategoryPlayoffFormat,
  closeRegularPhase,
  getPlayoffSlotSchedulesForAdmin,
  setPlayoffSlotSchedule,
} from "@/app/actions/admin"
import { findSlotSchedule, nextPrefill, type PlayoffSlotSchedule, type SlotPhase } from "@/lib/playoffs/slotSchedule"
import {
  PLAYOFF_FORMAT_LABEL,
  resolveSemifinalSide,
  semifinalSideLabel,
} from "@/lib/playoffs/generateProvisionalBracket"
import {
  adminSemifinalSeries,
  bracketUnavailableHint,
  buildAdminBracket,
  findPlacementSeries,
  formatNeedsMoreTeams,
  hasPlayoffSeries,
  playoffFormatHelp,
  seriesOutcome,
  unmatchedPlayoffSeries,
} from "@/lib/playoffs/adminBracket"
import {
  PLAYOFF_FORMATS,
  type PlacementMode,
  type PlayoffFormat,
  type ProvisionalBracket,
  type QuarterFinalMatchup,
} from "@/lib/playoffs/types"
import { isRegularPhaseCompleteForRounds } from "@/lib/playoffs/regularPhase"
import { planCloseRegularPhase, type CloseRegularPhasePlan } from "@/lib/playoffs/closeRegularPhase"
import { bracketStandings, creationBlockReason, findBracketMatchup, matchBlockReason } from "@/lib/playoffs/matchCreation"
import type { StandingsRow } from "@/lib/tournament/types"
import { canMarkCourtWalkover } from "@/lib/tournament/courtWalkoverRule"

// ─── helpers ─────────────────────────────────────────────────────────────────

function formatDate(date: string): string {
  const [year, month, day] = date.split("-")
  return `${day}/${month}/${year}`
}

// La base devuelve la hora con segundos ("20:00:00"); el campo de hora usa "20:00".
function hhmm(t: string | null | undefined): string {
  return t ? t.slice(0, 5) : ""
}

function formatTime(t: string): string {
  return t.slice(0, 5) + " hs"
}

// ─── Court form types ─────────────────────────────────────────────────────────

type CourtForm = {
  homePlayer1Id: string | null
  homePlayer2Id: string | null
  awayPlayer1Id: string | null
  awayPlayer2Id: string | null
  score: string
  winnerTeamId: string | null
  wo: boolean
}

type SeriesForm = {
  isGeneralWalkover: boolean
  walkoverWinnerId: string | null
  courts: [CourtForm, CourtForm, CourtForm]
  saved: boolean
  // Se tocó algún dato del resultado y todavía no se guardó.
  touched: boolean
}

// Resultado del último intento de guardado de una serie (se muestra junto al
// botón de guardar).
type SaveFeedback =
  | { status: "saved"; warning?: string }
  | { status: "error"; message: string }

type ActionResult = { success: boolean; error?: string }

const UNEXPECTED_SAVE_ERROR = "No se pudo guardar el resultado. Revisá la conexión y probá de nuevo."
type FormatSaveResult = Awaited<ReturnType<typeof setCategoryPlayoffFormat>>
const UNEXPECTED_SLOTS_READ_ERROR = "El formato se guardó, pero no se pudieron releer los horarios de cruce. Recargá la página para verlos."
const UNEXPECTED_SLOT_ERROR = "No se pudo guardar el horario del cruce. Revisá la conexión y probá de nuevo."
const UNEXPECTED_SCHEDULE_ERROR = "No se pudo guardar el día y la hora. Revisá la conexión y probá de nuevo."
const UNEXPECTED_LOAD_ERROR = "No se pudo cargar la fase final. Revisá la conexión y probá de nuevo."
// Campos de los formularios del panel: 44 px de alto y borde que se ve.
const FIELD = "h-11 border-border-strong"

function blankCourt(): CourtForm {
  return {
    homePlayer1Id: null,
    homePlayer2Id: null,
    awayPlayer1Id: null,
    awayPlayer2Id: null,
    score: "",
    winnerTeamId: null,
    wo: false,
  }
}

function playoffSeriesToForm(s: PlayoffSeriesForAdmin): SeriesForm {
  const courts = ([1, 2, 3] as const).map((n) => {
    const c = s.courts.find((x) => x.courtNumber === n)
    if (!c) return blankCourt()
    return {
      homePlayer1Id: c.homePlayer1Id,
      homePlayer2Id: c.homePlayer2Id,
      awayPlayer1Id: c.awayPlayer1Id,
      awayPlayer2Id: c.awayPlayer2Id,
      score: c.score ?? "",
      winnerTeamId: c.winnerTeamId,
      wo: c.isWalkover,
    }
  }) as [CourtForm, CourtForm, CourtForm]
  return {
    isGeneralWalkover: s.isGeneralWalkover,
    walkoverWinnerId: s.walkoverWinnerId,
    courts,
    saved: s.status === "completed" || s.status === "walkover",
    touched: false,
  }
}

// Avisa al manager que una tarjeta tiene algo tipeado sin guardar (y lo retira al desmontarse).
type DirtyReporter = (key: string, dirty: boolean) => void

function useReportDirty(report: DirtyReporter, key: string, dirty: boolean) {
  useEffect(() => {
    report(key, dirty)
    return () => report(key, false)
  }, [report, key, dirty])
}

// Motivo por el que todavía no se puede crear el partido (en lugar del formulario).
function CreationBlockedNote({ reason }: { reason: string }) {
  return (
    <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
      <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>{reason}</span>
    </p>
  )
}

// Caja con título para cada formulario de una tarjeta de cruce.
function ScheduleBox({ title, children }: { title: string; children: ReactNode }) {
  const titleId = useId()
  return (
    <div role="group" aria-labelledby={titleId} className="space-y-3 rounded-xl border border-dashed border-border p-3">
      <p id={titleId} className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        <CalendarDays className="size-3.5" aria-hidden />
        {title}
      </p>
      {children}
    </div>
  )
}

// Día y hora: en una columna en anchos chicos (el campo de día se recorta al
// ir lado a lado) y en dos desde `sm`.
function DayTimeFields({
  id,
  date,
  time,
  onDate,
  onTime,
}: {
  id: string
  date: string
  time: string
  onDate: (v: string) => void
  onTime: (v: string) => void
}) {
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      <div className="space-y-1">
        <Label htmlFor={`${id}-date`} className="text-xs text-muted-foreground">Día</Label>
        <Input id={`${id}-date`} type="date" value={date} onChange={(e) => onDate(e.target.value)} className={FIELD} />
      </div>
      <div className="space-y-1">
        <Label htmlFor={`${id}-time`} className="text-xs text-muted-foreground">Hora</Label>
        <Input id={`${id}-time`} type="time" value={time} onChange={(e) => onTime(e.target.value)} className={FIELD} />
      </div>
    </div>
  )
}

// ─── Main component ───────────────────────────────────────────────────────────

const AUTO_FORMAT = "auto"
const AUTO_FORMAT_LABEL = "Automático (cuartos con 5 o 6 equipos)"
const PLACEMENT_MODE_LABEL: Record<PlacementMode, string> = {
  pairs: "De a dos, el último sin partido",
  triangular: "Triangular entre los últimos tres",
}
const UNEXPECTED_FORMAT_ERROR = "No se pudo guardar el formato. Revisá la conexión y probá de nuevo."

export function PlayoffManager({ categories: initialCategories }: { categories: CategoryForAdmin[] }) {
  // Estado local: llega por props pero cambia al guardar el formato.
  const [categories, setCategories] = useState(initialCategories)
  const [categoryId, setCategoryId] = useState(initialCategories[0]?.id ?? "")
  const [playoffSeries, setPlayoffSeries] = useState<PlayoffSeriesForAdmin[]>([])
  const [teams, setTeams] = useState<TeamForAdmin[]>([])
  const [slotSchedules, setSlotSchedules] = useState<PlayoffSlotSchedule[]>([])
  const [standingRows, setStandingRows] = useState<StandingsRow[] | null>(null)
  const [loadedCategoryId, setLoadedCategoryId] = useState<string | null>(null)
  // La carga terminó (bien o mal): habilita guardar el formato aunque falle una lectura.
  const [settledCategoryId, setSettledCategoryId] = useState<string | null>(null)
  const [slotsError, setSlotsError] = useState<string | null>(null)
  // Falló alguna lectura de la categoría: se avisa y se puede reintentar.
  const [loadError, setLoadError] = useState<string | null>(null)
  // La fase regular terminó (el sitio ya muestra los equipos de cada cruce).
  const [regularComplete, setRegularComplete] = useState(false)
  // Qué pasaría al dar por terminada la fase regular (series sin resultado, etc.).
  const [closePlan, setClosePlan] = useState<CloseRegularPhasePlan | null>(null)
  // La categoría ya tiene fixture de fase regular: los equipos están definidos.
  const [hasRegularFixture, setHasRegularFixture] = useState(false)
  // La tabla no tiene a todos los equipos: el cuadro sale en orden alfabético.
  const [alphabetical, setAlphabetical] = useState(false)
  // Tarjetas con algo sin guardar (formato, horarios de cruce). No hace falta
  // re-renderizar: solo se lee al cambiar de categoría o cerrar la pestaña.
  const dirtyRef = useRef(new Set<string>())
  const reportDirty = useCallback<DirtyReporter>((key, dirty) => {
    if (dirty) dirtyRef.current.add(key)
    else dirtyRef.current.delete(key)
  }, [])
  // Categoría que se está viendo ahora: las respuestas tardías de otra se descartan.
  const currentCategoryRef = useRef(initialCategories[0]?.id ?? "")
  const [isPending, startTransition] = useTransition()
  // Vive acá (no en BracketSection) para que el aviso de guardado sobreviva
  // a un cambio de categoría y al refresco de datos.
  const [feedback, setFeedback] = useState<Record<string, SaveFeedback | undefined>>({})
  const [announcement, setAnnouncement] = useState("")
  // Error de "Dar por terminada la fase regular" que sobrevive a la recarga (el bloque se desmonta).
  const [closeError, setCloseError] = useState<string | null>(null)

  const category = categories.find((c) => c.id === categoryId)
  const savedFormat = category?.playoffFormat ?? null
  const savedMode = category?.placementMode ?? "pairs"
  const loaded = loadedCategoryId === categoryId

  // El cuadro se arma con el formato guardado: cambiarlo lo recalcula sin recargar.
  const built = useMemo(
    () =>
      loaded && standingRows
        ? buildAdminBracket(standingRows, playoffSeries, { format: savedFormat, placementMode: savedMode })
        : null,
    [loaded, standingRows, playoffSeries, savedFormat, savedMode],
  )

  function handleFeedback(seriesId: string, next: SaveFeedback | undefined) {
    setFeedback((prev) => ({ ...prev, [seriesId]: next }))
    if (next?.status === "saved") {
      setAnnouncement(next.warning ? `Resultado guardado. ${next.warning}` : "Resultado guardado.")
    } else if (next === undefined) {
      setAnnouncement("")
    }
  }

  function handleFormatSaved(format: PlayoffFormat | null, placementMode: PlacementMode, result: FormatSaveResult) {
    const savedCategoryId = categoryId
    setCategories((prev) =>
      prev.map((c) => (c.id === savedCategoryId ? { ...c, playoffFormat: format, placementMode } : c)),
    )
    // Si el admin ya cambió de categoría, los horarios que se ven no son los de esta.
    if (format !== savedFormat && currentCategoryRef.current === savedCategoryId) {
      if (result.warning) {
        // El borrado de horarios de cruce falló: se vuelve a leer lo que quedó.
        getPlayoffSlotSchedulesForAdmin(savedCategoryId).then(
          (slots) => {
            if (currentCategoryRef.current === savedCategoryId) setSlotSchedules(slots)
          },
          (e) => {
            console.error("No se pudieron releer los horarios de cruce", e)
            if (currentCategoryRef.current === savedCategoryId) setSlotsError(UNEXPECTED_SLOTS_READ_ERROR)
          },
        )
      } else {
        // El servidor borró los horarios de cruce de la categoría.
        setSlotSchedules([])
      }
    }
    setAnnouncement("Formato de la fase final guardado.")
  }

  // El horario del cruce se actualiza en el lugar: no hace falta recargar todo.
  function handleSlotSaved(slot: PlayoffSlotSchedule) {
    setSlotSchedules((prev) => {
      const rest = prev.filter((x) => !(x.phase === slot.phase && x.matchNumber === slot.matchNumber))
      return slot.scheduledDate ? [...rest, slot] : rest
    })
    setAnnouncement(slot.scheduledDate ? "Horario publicado en el sitio." : "Horario del cruce borrado.")
  }

  function loadData(catId: string) {
    startTransition(async () => {
      setSlotsError(null)
      setLoadError(null)
      try {
        await loadCategory(catId)
      } catch (e) {
        console.error("No se pudo cargar la fase final", e)
        if (currentCategoryRef.current === catId) setLoadError(UNEXPECTED_LOAD_ERROR)
      } finally {
        // Una respuesta de otra categoría (ya abandonada) no marca esta como asentada.
        if (currentCategoryRef.current === catId) setSettledCategoryId(catId)
      }
    })
  }

  async function loadCategory(catId: string) {
    {
      const [s, ps, teams, slots, rounds] = await Promise.all([
        getStandingsForAdmin(catId),
        getPlayoffSeriesForAdmin(catId),
        getTeamsForAdmin(catId),
        getPlayoffSlotSchedulesForAdmin(catId),
        // Solo sirve para saber si terminó la fase regular: si falla, no tumba la carga.
        getRoundsForAdmin(catId).catch(() => []),
      ])
      // El admin ya cambió de categoría: esta respuesta es vieja.
      if (currentCategoryRef.current !== catId) return
      setRegularComplete(isRegularPhaseCompleteForRounds(rounds))
      setHasRegularFixture(rounds.length > 0)
      setClosePlan(planCloseRegularPhase(rounds.flatMap((r) => r.series)))
      setPlayoffSeries(ps)
      setSlotSchedules(slots)
      setTeams(teams)

      // Usar standings reales si hay tantos como equipos, sino usar equipos en orden como provisional
      // (misma regla que usa el servidor para rechazar la creación: matchCreation.ts)
      const { rows: bracketRows, tableComplete } = bracketStandings(s, teams)
      setAlphabetical(!tableComplete)
      setStandingRows(bracketRows)
      setLoadedCategoryId(catId)
    }
  }

  useEffect(() => {
    currentCategoryRef.current = categoryId
  }, [categoryId])

  // Cerrar o recargar la pestaña con algo sin guardar.
  useEffect(() => {
    function onBeforeUnload(e: BeforeUnloadEvent) {
      if (dirtyRef.current.size === 0) return
      e.preventDefault()
      e.returnValue = ""
    }
    window.addEventListener("beforeunload", onBeforeUnload)
    return () => window.removeEventListener("beforeunload", onBeforeUnload)
  }, [])

  useEffect(() => {
    if (categoryId) loadData(categoryId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categoryId])

  return (
    <div className="space-y-6">
      <Card className="border-t-4 border-t-primary">
        <CardContent className="pt-6">
          <div className="w-full space-y-1.5 sm:max-w-xs">
            <Label htmlFor="playoff-category" className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <Trophy className="size-3.5 text-accent" aria-hidden />
              Categoría
            </Label>
            <Select
              value={categoryId}
              onValueChange={(v) => {
                if (!v || v === categoryId) return
                const pending = dirtyRef.current.size
                if (
                  pending > 0 &&
                  !window.confirm(
                    `Hay ${pending === 1 ? "1 cambio" : `${pending} cambios`} sin guardar en la fase final de ${category?.name ?? "esta categoría"} (formato, horarios de cruce o resultados). Si cambiás de categoría se pierden. ¿Cambiar igual?`,
                  )
                ) {
                  return
                }
                setCloseError(null)
                setCategoryId(v)
              }}
            >
              <SelectTrigger id="playoff-category" className={`${FIELD} w-full`}>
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

      {categoryId && (
        <PlayoffFormatCard
          // Las claves de los hermanos tienen que ser distintas: con la misma
          // (antes las dos eran categoryId) React duplicaba la tarjeta al
          // cambiar de categoría.
          key={`format-${categoryId}`}
          categoryId={categoryId}
          categoryName={category?.name ?? ""}
          onDirtyChange={reportDirty}
          savedFormat={savedFormat}
          savedMode={savedMode}
          teamCount={loaded ? teams.length : null}
          loadFailed={loadError !== null}
          hasRegularFixture={hasRegularFixture}
          hasSeries={loaded && hasPlayoffSeries(playoffSeries)}
          slotCount={loaded ? slotSchedules.length : 0}
          slotsLoaded={settledCategoryId === categoryId}
          onSaved={handleFormatSaved}
        />
      )}

      {slotsError && <ActionErrorMessage message={slotsError} />}
      {closeError && <ActionErrorMessage message={closeError} />}

      {loadError && (
        <div className="space-y-3">
          <Notice variant="error" title={loadError} />
          <Button type="button" variant="outline" className="h-11" disabled={isPending} onClick={() => loadData(categoryId)}>
            Reintentar
          </Button>
        </div>
      )}

      <p role="status" className="sr-only">
        {announcement}
      </p>

      {/* Pantalla completa solo sin cuadro de esta categoría (primera carga o
          cambio de categoría); en un refresco la sección sigue montada. */}
      {isPending && !built ? (
        <div className="flex items-center justify-center py-12" role="status" aria-label="Cargando">
          <Loader2 className="size-6 animate-spin text-muted-foreground" aria-hidden />
          <span className="sr-only">Cargando la fase final…</span>
        </div>
      ) : built && "error" in built ? (
        <EmptyState title="Todavía no se puede armar el cuadro" icon={Trophy}>
          {playoffFormatHelp(savedFormat, savedMode, teams.length)} {bracketUnavailableHint(teams.length)}
        </EmptyState>
      ) : built ? (
        <>
        {isPending && (
          <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden />
            Actualizando…
          </p>
        )}
        <BracketSection
          key={`bracket-${categoryId}`}
          bracket={built.bracket}
          categoryId={categoryId}
          categoryName={category?.name ?? ""}
          regularPhaseComplete={regularComplete}
          closePlan={closePlan}
          onRegularPhaseClosed={(cancelled, error) => {
            setCloseError(error ?? null)
            setAnnouncement(
              error
                ? error
                : `Fase regular dada por terminada: se ${cancelled === 1 ? "canceló 1 serie" : `cancelaron ${cancelled} series`}.`,
            )
            loadData(categoryId)
          }}
          alphabetical={alphabetical}
          onDirtyChange={reportDirty}
          playoffSeries={playoffSeries}
          teams={teams}
          slotSchedules={slotSchedules}
          onSlotSaved={handleSlotSaved}
          feedback={feedback}
          onFeedback={handleFeedback}
          refreshing={isPending}
          onRefresh={() => loadData(categoryId)}
        />
        </>
      ) : null}
    </div>
  )
}

// ─── Formato de la fase final ─────────────────────────────────────────────────

function PlayoffFormatCard({
  categoryId,
  categoryName,
  onDirtyChange,
  savedFormat,
  savedMode,
  teamCount,
  loadFailed,
  hasRegularFixture,
  hasSeries,
  slotCount,
  slotsLoaded,
  onSaved,
}: {
  categoryId: string
  categoryName: string
  onDirtyChange: DirtyReporter
  savedFormat: PlayoffFormat | null
  savedMode: PlacementMode
  teamCount: number | null
  // Falló la carga de la categoría: los equipos no se van a mostrar.
  loadFailed: boolean
  // Con fixture regular, un formato nuevo que pide más equipos de los que hay no se guarda.
  hasRegularFixture: boolean
  hasSeries: boolean
  // Horarios de cruce cargados: cambiar el formato los borra.
  slotCount: number
  // Hasta que carguen los horarios no se puede guardar: faltaría el aviso de que se borran.
  slotsLoaded: boolean
  onSaved: (format: PlayoffFormat | null, placementMode: PlacementMode, result: FormatSaveResult) => void
}) {
  const [formatValue, setFormatValue] = useState<PlayoffFormat | typeof AUTO_FORMAT>(savedFormat ?? AUTO_FORMAT)
  const [mode, setMode] = useState<PlacementMode>(savedMode)
  const [saving, startSaving] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [justSaved, setJustSaved] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const format = formatValue === AUTO_FORMAT ? null : formatValue
  // El modo solo cuenta con un formato elegido.
  const dirty = format !== savedFormat || (format !== null && mode !== savedMode)
  const willClearSlots = format !== savedFormat && slotCount > 0
  // El formato pide más equipos de los que tiene la categoría.
  const needsMoreTeams = teamCount !== null && formatNeedsMoreTeams({ format, savedFormat, teamCount, hasRegularFixture })
  useReportDirty(onDirtyChange, "format", dirty)

  function handleSave() {
    setError(null)
    setJustSaved(false)
    setNotice(null)
    startSaving(async () => {
      let result: Awaited<ReturnType<typeof setCategoryPlayoffFormat>>
      try {
        result = await setCategoryPlayoffFormat({ categoryId, format, placementMode: mode })
      } catch (e) {
        console.error("No se pudo guardar el formato de la fase final", e)
        result = { success: false, error: UNEXPECTED_FORMAT_ERROR }
      }
      if (!result.success) {
        setError(result.error ?? UNEXPECTED_FORMAT_ERROR)
        return
      }
      setJustSaved(true)
      const parts = [
        result.clearedSlotSchedules ? `${result.clearedSlotSchedules === 1 ? "Se borró 1 horario" : `Se borraron ${result.clearedSlotSchedules} horarios`} de cruce de ${categoryName}.` : null,
        result.warning ?? null,
      ].filter(Boolean)
      setNotice(parts.length > 0 ? parts.join(" ") : null)
      onSaved(format, mode, result)
    })
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="font-heading text-base">Formato de la fase final · {categoryName}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="playoff-format" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Formato
            </Label>
            <Select
              value={formatValue}
              onValueChange={(v: string | null) => {
                if (!v) return
                setFormatValue(v as PlayoffFormat | typeof AUTO_FORMAT)
                setJustSaved(false)
              }}
            >
              <SelectTrigger id="playoff-format" aria-describedby="playoff-format-help" className={`${FIELD} w-full`}>
                <SelectValue>
                  {formatValue === AUTO_FORMAT ? AUTO_FORMAT_LABEL : PLAYOFF_FORMAT_LABEL[formatValue]}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={AUTO_FORMAT}>{AUTO_FORMAT_LABEL}</SelectItem>
                {PLAYOFF_FORMATS.map((f) => (
                  <SelectItem key={f} value={f}>
                    {PLAYOFF_FORMAT_LABEL[f]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {format && (
            <div className="space-y-1.5">
              <Label htmlFor="placement-mode" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Si quedan equipos impares fuera del cuadro
              </Label>
              <Select
                value={mode}
                onValueChange={(v: string | null) => {
                  if (!v) return
                  setMode(v as PlacementMode)
                  setJustSaved(false)
                }}
              >
                <SelectTrigger id="placement-mode" aria-describedby="playoff-format-help" className={`${FIELD} w-full`}>
                  <SelectValue>{PLACEMENT_MODE_LABEL[mode]}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(PLACEMENT_MODE_LABEL) as PlacementMode[]).map((m) => (
                    <SelectItem key={m} value={m}>
                      {PLACEMENT_MODE_LABEL[m]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>

        {/* Siempre en el DOM: los selectores lo referencian con aria-describedby. */}
        <p id="playoff-format-help" className="text-sm text-muted-foreground">
          {teamCount !== null
            ? playoffFormatHelp(format, mode, teamCount)
            : loadFailed
              ? "No se pudieron cargar los equipos de la categoría."
              : "Cargando los equipos de la categoría…"}
        </p>

        {willClearSlots && (
          <p id="playoff-format-slots-warning" className="flex items-start gap-1.5 text-sm font-medium text-foreground">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-pending" aria-hidden />
            <span>
              {slotCount === 1 ? "Hay 1 horario de cruce guardado. Cambiar el formato lo borra" : `Hay ${slotCount} horarios de cruce guardados. Cambiar el formato los borra a todos`} (también los de cruces que ya tienen partido y no se ven abajo), porque cada lugar del cuadro pasa a ser otro cruce. Los partidos ya creados no se tocan.
            </span>
          </p>
        )}

        {hasSeries && dirty && (
          <p id="playoff-format-warning" className="flex items-start gap-1.5 text-sm font-medium text-foreground">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-pending" aria-hidden />
            <span>Ya hay partidos creados. Cambiar el formato no los borra: los que no encajen quedan listados abajo.</span>
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            className="h-auto min-h-11 whitespace-normal py-2"
            disabled={!dirty || saving || !slotsLoaded || needsMoreTeams}
            onClick={handleSave}
            aria-describedby={[hasSeries && dirty ? "playoff-format-warning" : null, willClearSlots ? "playoff-format-slots-warning" : null].filter(Boolean).join(" ") || undefined}
          >
            {saving ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : justSaved ? (
              <Check className="size-4" aria-hidden />
            ) : (
              <Save className="size-4" aria-hidden />
            )}
            {saving
              ? "Guardando…"
              : justSaved
                ? "Guardado"
                : willClearSlots
                  ? `Guardar formato y borrar ${slotCount === 1 ? "1 horario" : `${slotCount} horarios`}`
                  : "Guardar formato"}
          </Button>
          {error && <ActionErrorMessage message={error} />}
        </div>
        {notice && <p role="status" className="text-sm text-foreground">{notice}</p>}
      </CardContent>
    </Card>
  )
}

// ─── Bracket section ──────────────────────────────────────────────────────────

function BracketSection({
  bracket,
  categoryId,
  categoryName,
  regularPhaseComplete,
  closePlan,
  onRegularPhaseClosed,
  alphabetical,
  onDirtyChange,
  playoffSeries,
  teams,
  slotSchedules,
  onSlotSaved,
  feedback,
  onFeedback,
  refreshing,
  onRefresh,
}: {
  bracket: ProvisionalBracket
  categoryId: string
  categoryName: string
  regularPhaseComplete: boolean
  closePlan: CloseRegularPhasePlan | null
  onRegularPhaseClosed: (cancelled: number, error?: string) => void
  alphabetical: boolean
  onDirtyChange: DirtyReporter
  playoffSeries: PlayoffSeriesForAdmin[]
  teams: TeamForAdmin[]
  slotSchedules: PlayoffSlotSchedule[]
  onSlotSaved: (slot: PlayoffSlotSchedule) => void
  feedback: Record<string, SaveFeedback | undefined>
  onFeedback: (seriesId: string, next: SaveFeedback | undefined) => void
  // El cuadro se está recargando: no se pueden crear partidos hasta que llegue.
  refreshing: boolean
  onRefresh: () => void
}) {
  const [forms, setForms] = useState<Record<string, SeriesForm>>(() => {
    const init: Record<string, SeriesForm> = {}
    for (const s of playoffSeries) init[s.id] = playoffSeriesToForm(s)
    return init
  })
  const [savingId, setSavingId] = useState<string | null>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)

  // La sección sigue montada al refrescar: las series nuevas se agregan y las
  // que no tienen cambios sin guardar (saved) se releen del servidor. Una con
  // edición a medio cargar (saved: false) se respeta.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setForms((prev) => {
      const next = { ...prev }
      for (const s of playoffSeries) {
        if (!next[s.id] || next[s.id].saved) {
          next[s.id] = playoffSeriesToForm(s)
        }
      }
      return next
    })
  }, [playoffSeries])

  function updateForm(seriesId: string, updater: (prev: SeriesForm) => SeriesForm) {
    setForms((prev) => ({
      ...prev,
      [seriesId]: updater(prev[seriesId] ?? blankSeriesForm()),
    }))
  }

  // Resultados a medio cargar: cuentan como cambios sin guardar.
  useReportDirty(onDirtyChange, "results", Object.values(forms).some((f) => f.touched))

  async function handleSaveSeries(seriesId: string, homeTeamId: string, awayTeamId: string) {
    const form = forms[seriesId]
    if (!form) return
    setSavingId(seriesId)
    onFeedback(seriesId, undefined)
    const courts: CourtInput[] = form.courts.map((c, i) => ({
      courtNumber: (i + 1) as 1 | 2 | 3,
      homePlayer1Id: c.homePlayer1Id,
      homePlayer2Id: c.homePlayer2Id,
      awayPlayer1Id: c.awayPlayer1Id,
      awayPlayer2Id: c.awayPlayer2Id,
      score: c.score,
      winnerTeamId: c.winnerTeamId,
      isWalkover: c.wo,
    }))
    let next: SaveFeedback
    let saved = false
    try {
      const result = await saveSeriesResult({
        seriesId,
        homeTeamId,
        awayTeamId,
        isGeneralWalkover: form.isGeneralWalkover,
        walkoverWinnerId: form.walkoverWinnerId,
        courts,
      })
      if (result.success) {
        saved = true
        updateForm(seriesId, (prev) => ({ ...prev, saved: true, touched: false }))
        next = { status: "saved", warning: result.warning }
      } else {
        next = { status: "error", message: result.error ?? UNEXPECTED_SAVE_ERROR }
      }
    } catch (e) {
      console.error("No se pudo guardar el resultado de playoff", e)
      next = { status: "error", message: UNEXPECTED_SAVE_ERROR }
    } finally {
      setSavingId(null)
    }
    onFeedback(seriesId, next)
    if (saved) onRefresh()
  }

  const tableComplete = !alphabetical
  const matchContext: MatchContext = {
    categoryId,
    regularPhaseComplete,
    tableComplete,
    bracket,
    playoffSeries,
    onDirtyChange,
    teams,
    slotSchedules,
    onSlotSaved,
    forms,
    savingId,
    feedback,
    refreshing,
    onFormChange: updateForm,
    onSaveSeries: handleSaveSeries,
    scheduleSeries: async (params) => {
      const result = await upsertPlayoffSeries(params)
      if (result.success) onRefresh()
      return result
    },
    rescheduleSeries: async (seriesId, date, time) => {
      const result = await updateSeriesSchedule(seriesId, date, time)
      if (result.success) onRefresh()
      return result
    },
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <h2 ref={headingRef} tabIndex={-1} className="font-heading text-lg font-bold text-foreground outline-none">
          Fase final · {categoryName}
        </h2>
        <Badge variant="outline" className="text-muted-foreground text-xs">Provisorio</Badge>
      </div>

      <div role="note" className="rounded-lg border-l-4 border-brand bg-brand-light px-4 py-3.5 text-foreground">
        {regularPhaseComplete ? (
          <p className="text-sm">La fase regular terminó: el sitio ya muestra los equipos de cada cruce.</p>
        ) : (
          <>
            <p className="font-bold">Lo que ves acá no es lo que ve el público</p>
            <p className="text-sm">
              El panel muestra los equipos según la tabla de hoy; en el sitio, hasta que termine la fase regular, cada
              cruce se ve solo con posiciones (por ejemplo «4.º vs 5.º»). Hasta que termine no se pueden crear partidos
              nuevos de la fase final: podés publicar el día y la hora del cruce. Un cruce que ya tiene partido creado
              sí muestra sus equipos.
            </p>
          </>
        )}
      </div>

      {!regularPhaseComplete && closePlan?.canClose && (
        <CloseRegularPhaseBlock
          categoryId={categoryId}
          plan={closePlan}
          refreshing={refreshing}
          onClosed={(cancelled, error) => {
            // El bloque se desmonta al recargar: el foco pasa al encabezado de la sección.
            headingRef.current?.focus()
            onRegularPhaseClosed(cancelled, error)
          }}
        />
      )}

      {alphabetical && (
        <Notice variant="error" title="Todavía no hay tabla de posiciones completa en esta categoría.">
          El orden de abajo es alfabético, no deportivo. Los partidos de la fase final se crean cuando la tabla de
          posiciones esté completa.
          {regularPhaseComplete && " Como la fase regular ya terminó, recalculá la tabla desde Resultados («Recalcular tabla»)."}
        </Notice>
      )}

      {bracket.quarterfinals.length > 0 &&
        bracket.byes.map((bye) => <ByeCard key={bye.seed} seed={bye.seed} teamName={bye.team.name} />)}

      {bracket.quarterfinals.map((qf) => (
        <QFCard
          key={qf.matchNumber}
          qf={qf}
          categoryId={categoryId}
          existingSeries={
            qf.seriesId
              ? playoffSeries.find((s) => s.id === qf.seriesId && s.phase === "quarterfinal")
              : playoffSeries.find(
                  (s) =>
                    s.phase === "quarterfinal" &&
                    ((s.homeTeam.id === qf.home.team.id && s.awayTeam.id === qf.away.team.id) ||
                      (s.homeTeam.id === qf.away.team.id && s.awayTeam.id === qf.home.team.id)),
                )
          }
          slotSchedule={findSlotSchedule(slotSchedules, "quarterfinal", qf.matchNumber)}
          onSlotSaved={onSlotSaved}
          onDirtyChange={onDirtyChange}
          refreshing={refreshing}
          // Los dos equipos de un cuarto salen del cuadro: solo falta fase regular y tabla.
          blockReason={creationBlockReason({ regularPhaseComplete, tableComplete, teamsKnown: true })}
          form={forms[qf.seriesId ?? ""] ?? null}
          saving={savingId === qf.seriesId}
          feedback={qf.seriesId ? feedback[qf.seriesId] : undefined}
          onFormChange={(updater) => {
            if (qf.seriesId) updateForm(qf.seriesId, updater)
          }}
          onSaveSeries={(id, hId, aId) => handleSaveSeries(id, hId, aId)}
          onRefresh={onRefresh}
        />
      ))}

      {/* Semifinales, final y 3.er puesto */}
      <SemiFinalAndFinalSection bracket={bracket} playoffSeries={playoffSeries} ctx={matchContext} />

      <PlacementSection bracket={bracket} playoffSeries={playoffSeries} ctx={matchContext} />

      <OrphanSeriesSection bracket={bracket} playoffSeries={playoffSeries} ctx={matchContext} />
    </div>
  )
}

// ─── Dar por terminada la fase regular ───────────────────────────────────────

const UNEXPECTED_CLOSE_ERROR = "No se pudo dar por terminada la fase regular. Revisá la conexión y probá de nuevo."

// Cancela de una todas las series regulares sin resultado (decisión 2026-12-03).
// Solo se muestra con al menos un resultado cargado y series sin resultado.
function CloseRegularPhaseBlock({
  categoryId,
  plan,
  refreshing,
  onClosed,
}: {
  categoryId: string
  plan: CloseRegularPhasePlan
  refreshing: boolean
  onClosed: (cancelled: number, error?: string) => void
}) {
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isClosing, startClosing] = useTransition()
  const titleId = useId()
  const confirmRef = useRef<HTMLButtonElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const descId = useId()
  // Foco al abrir o cancelar la confirmación (al confirmar con éxito lo mueve el padre).
  const wasConfirming = useRef(false)
  const count = plan.toCancel.length
  const seriesText = count === 1 ? "1 serie regular sin resultado" : `${count} series regulares sin resultado`

  useEffect(() => {
    if (confirming) confirmRef.current?.focus()
    else if (wasConfirming.current) triggerRef.current?.focus()
    wasConfirming.current = confirming
  }, [confirming])

  function handleConfirm() {
    setError(null)
    startClosing(async () => {
      let result: Awaited<ReturnType<typeof closeRegularPhase>>
      try {
        result = await closeRegularPhase(categoryId)
      } catch (e) {
        console.error("No se pudo dar por terminada la fase regular", e)
        setError(UNEXPECTED_CLOSE_ERROR)
        return
      }
      if (!result.success) {
        setError(result.error ?? UNEXPECTED_CLOSE_ERROR)
        // Si ya se cancelaron series, los datos cambiaron aunque haya fallado el recálculo:
        // el error sube al panel porque este bloque se desmonta al recargar.
        if (result.cancelled > 0) {
          wasConfirming.current = false
          setConfirming(false)
          onClosed(result.cancelled, result.error ?? UNEXPECTED_CLOSE_ERROR)
        }
        return
      }
      wasConfirming.current = false
      setConfirming(false)
      onClosed(result.cancelled)
    })
  }

  return (
    <div role="group" aria-labelledby={titleId} className="space-y-3 rounded-lg border border-border bg-card px-4 py-3.5">
      <div className="space-y-1">
        <p id={titleId} className="font-bold text-foreground">Fase regular sin terminar</p>
        <p className="text-sm text-muted-foreground">
          Quedan {seriesText}. Mientras haya series sin resultado no se pueden crear los partidos de la fase final.
        </p>
      </div>

      {!confirming ? (
        <Button
          ref={triggerRef}
          type="button"
          variant="outline"
          className="h-11 w-full sm:w-auto"
          disabled={refreshing}
          onClick={() => setConfirming(true)}
        >
          Dar por terminada la fase regular
        </Button>
      ) : (
        <div
          role="group"
          aria-labelledby={`${descId}-title`}
          aria-describedby={`${descId}-text`}
          className="space-y-3 rounded-lg border-l-4 border-pending bg-muted/40 px-4 py-3"
        >
          <p id={`${descId}-title`} className="text-sm font-semibold text-foreground">
            Se {count === 1 ? "cancela 1 serie" : `cancelan ${count} series`} sin resultado. ¿Confirmás?
          </p>
          <p id={`${descId}-text`} className="text-sm text-muted-foreground">
            Dejan de contar como pendientes y la fase regular pasa a terminada. No suman puntos en la tabla. No hay un
            botón para deshacerlo: si una serie cancelada se llega a jugar, se puede cargar su resultado desde
            Resultados y vuelve a contar. Si ya hay partidos de fase final creados, cargar tarde ese resultado puede
            cambiar la tabla y los cruces.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button ref={confirmRef} type="button" className="h-11" disabled={isClosing} onClick={handleConfirm}>
              {isClosing && <Loader2 className="size-4 animate-spin" aria-hidden />}
              Sí, dar por terminada
            </Button>
            <Button type="button" variant="ghost" className="h-11" disabled={isClosing} onClick={() => setConfirming(false)}>
              Cancelar
            </Button>
          </div>
        </div>
      )}
      {error && <ActionErrorMessage message={error} />}
    </div>
  )
}

// ─── Bye card ────────────────────────────────────────────────────────────────

function ByeCard({ seed, teamName }: { seed: number; teamName: string }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-muted/30 px-4 py-3">
      <SeedBadge seed={seed} />
      <span className="font-medium text-foreground flex-1">{teamName}</span>
      <Badge className="bg-primary/10 text-primary hover:bg-primary/10">Pasa directo a semifinal</Badge>
    </div>
  )
}

// ─── QF Card ─────────────────────────────────────────────────────────────────

function QFCard({
  qf,
  categoryId,
  existingSeries,
  slotSchedule,
  onSlotSaved,
  onDirtyChange,
  refreshing,
  blockReason,
  form,
  saving,
  feedback,
  onFormChange,
  onSaveSeries,
  onRefresh,
}: {
  qf: QuarterFinalMatchup
  categoryId: string
  existingSeries?: PlayoffSeriesForAdmin
  slotSchedule?: PlayoffSlotSchedule
  onSlotSaved: (slot: PlayoffSlotSchedule) => void
  onDirtyChange: DirtyReporter
  // El cuadro se está recargando: no se puede crear el partido hasta que llegue.
  refreshing: boolean
  // Motivo por el que todavía no se puede crear el partido (null = se puede).
  // Con serie ya creada no aplica: se puede reprogramar y cargar el resultado.
  blockReason: string | null
  form: SeriesForm | null
  saving: boolean
  feedback?: SaveFeedback
  onFormChange: (updater: (prev: SeriesForm) => SeriesForm) => void
  onSaveSeries: (seriesId: string, homeTeamId: string, awayTeamId: string) => void
  onRefresh: () => void
}) {
  // Sin serie, se precarga el horario del cruce (si lo hay); con serie, solo lo de la serie.
  const defaultDate = existingSeries ? (existingSeries.scheduledDate ?? "") : (slotSchedule?.scheduledDate ?? "")
  const defaultTime = hhmm(existingSeries ? existingSeries.scheduledTime : slotSchedule?.scheduledTime)
  const [scheduleDate, setScheduleDate] = useState(defaultDate)
  const [scheduleTime, setScheduleTime] = useState(defaultTime)
  const hasSeries = !!existingSeries
  // Último valor que se precargó en cada campo (para no pisar lo que tipeó el admin).
  const lastDate = useRef(defaultDate)
  const lastTime = useRef(defaultTime)
  const [scheduleError, setScheduleError] = useState<string | null>(null)
  const [isScheduling, startScheduling] = useTransition()
  const [showResult, setShowResult] = useState(false)
  const fieldsId = useId()
  // Día u hora tipeados que todavía no se guardaron.
  // Un formulario de creación que no se muestra no cuenta como cambio sin guardar.
  const showScheduleForm = hasSeries || !blockReason
  useReportDirty(
    onDirtyChange,
    `qf-${qf.matchNumber}-schedule`,
    showScheduleForm && (scheduleDate !== defaultDate || scheduleTime !== defaultTime),
  )

  // Sync inputs cuando existingSeries llega o cambia después de un refresh
  useEffect(() => {
    // Con serie manda la serie. Sin serie, el campo sigue al horario del cruce
    // mientras tenga lo último que se precargó; lo que el admin tipeó se respeta.
    // Los valores previos se capturan ANTES de pisar los refs: los updaters de
    // setState corren después y no pueden leer el ref ya actualizado.
    const prevDate = lastDate.current
    const prevTime = lastTime.current
    lastDate.current = defaultDate
    lastTime.current = defaultTime
    setScheduleDate((cur) => (hasSeries ? defaultDate : nextPrefill({ current: cur, lastDefault: prevDate, nextDefault: defaultDate })))
    setScheduleTime((cur) => (hasSeries ? defaultTime : nextPrefill({ current: cur, lastDefault: prevTime, nextDefault: defaultTime })))
  }, [defaultDate, defaultTime, hasSeries])

  // If series already exists (from DB), use its home/away — otherwise use bracket order
  const homeTeamId = existingSeries?.homeTeam.id ?? qf.home.team.id
  const awayTeamId = existingSeries?.awayTeam.id ?? qf.away.team.id
  const homeTeamName = existingSeries?.homeTeam.name ?? qf.home.team.name
  const awayTeamName = existingSeries?.awayTeam.name ?? qf.away.team.name
  const homePlayers: PlayerInfo[] = existingSeries?.homeTeam.players ?? []
  const awayPlayers: PlayerInfo[] = existingSeries?.awayTeam.players ?? []

  async function handleSchedule() {
    if (!scheduleDate || !showScheduleForm) return
    setScheduleError(null)
    startScheduling(async () => {
      let result: ActionResult
      try {
        if (existingSeries) {
          result = await updateSeriesSchedule(existingSeries.id, scheduleDate, scheduleTime)
        } else {
          result = await createQuarterFinalSeries(categoryId, qf.home.team.id, qf.away.team.id, scheduleDate, scheduleTime)
        }
      } catch (e) {
        console.error("No se pudo guardar el día y la hora de cuartos", e)
        result = { success: false, error: UNEXPECTED_SCHEDULE_ERROR }
      }
      if (!result.success) {
        setScheduleError(result.error ?? UNEXPECTED_SCHEDULE_ERROR)
        return
      }
      onRefresh()
    })
  }

  const seriesForm = form ?? blankSeriesForm()

  return (
    <Card className="border-t-4 border-t-accent overflow-hidden">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="text-xs font-medium">Cuartos de final</Badge>
          {qf.status === "completed" && (
            <Badge className="bg-primary text-primary-foreground text-xs">Jugado</Badge>
          )}
          {qf.status === "scheduled" && (
            <Badge variant="outline" className="text-xs text-pending border-pending">Programado</Badge>
          )}
        </div>
        <CardTitle className="font-heading text-base">
          <span className="inline-flex items-center gap-1.5">
            <SeedBadge seed={qf.home.seed} />
            <span>{homeTeamName}</span>
          </span>
          <span className="px-2 text-muted-foreground">vs</span>
          <span className="inline-flex items-center gap-1.5">
            <SeedBadge seed={qf.away.seed} />
            <span>{awayTeamName}</span>
          </span>
        </CardTitle>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Sin partido: primero el horario del cruce y después crear el partido. */}
        {!existingSeries && (
          <SlotScheduleControl
            categoryId={categoryId}
            phase="quarterfinal"
            matchNumber={qf.matchNumber}
            saved={slotSchedule}
            onSaved={onSlotSaved}
            onDirtyChange={onDirtyChange}
          />
        )}

        {!showScheduleForm && blockReason && <CreationBlockedNote reason={blockReason} />}

        {showScheduleForm && (
        <ScheduleBox title={existingSeries ? "Día y hora del partido" : "Crear el partido con equipos"}>
          {!existingSeries && (
            <p className="text-xs text-muted-foreground">Crea el partido con los equipos de este cruce.</p>
          )}
          <DayTimeFields
            id={fieldsId}
            date={scheduleDate}
            time={scheduleTime}
            onDate={setScheduleDate}
            onTime={setScheduleTime}
          />
          <Button
            type="button"
            disabled={!scheduleDate || isScheduling || (!existingSeries && refreshing)}
            onClick={handleSchedule}
            variant="outline"
            className="h-11 w-full"
          >
            {isScheduling ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : existingSeries ? (
              <Save className="size-4" aria-hidden />
            ) : (
              <Plus className="size-4" aria-hidden />
            )}
            {existingSeries ? "Guardar día y hora" : "Crear partido con estos equipos"}
          </Button>
          {scheduleError && <ActionErrorMessage message={scheduleError} />}
          {existingSeries?.scheduledDate && (
            <p className="text-xs text-muted-foreground">
              <Clock className="mr-1 inline size-3" aria-hidden />
              Programado: {formatDate(existingSeries.scheduledDate)}
              {existingSeries.scheduledTime ? ` ${formatTime(existingSeries.scheduledTime)}` : ""}
            </p>
          )}
        </ScheduleBox>
        )}

        {/* Result section — only if series exists */}
        {existingSeries && (
          <>
            <Button
              type="button"
              variant="outline"
              className="h-11 w-full"
              onClick={() => setShowResult((v) => !v)}
            >
              {showResult ? "Ocultar resultado" : "Cargar / editar resultado"}
            </Button>

            {showResult && (
              <PlayoffSeriesEditor
                homeTeamId={homeTeamId}
                awayTeamId={awayTeamId}
                homeTeamName={homeTeamName}
                awayTeamName={awayTeamName}
                homePlayers={homePlayers}
                awayPlayers={awayPlayers}
                form={seriesForm}
                saving={saving}
                feedback={feedback}
                onChange={onFormChange}
                onSave={() => onSaveSeries(existingSeries.id, homeTeamId, awayTeamId)}
              />
            )}
          </>
        )}
      </CardContent>
    </Card>
  )
}

// ─── Semifinales, final, 3.er puesto y partidos por puesto ───────────────────

// Lo que comparten todas las tarjetas de partido de esta sección.
type MatchContext = {
  categoryId: string
  regularPhaseComplete: boolean
  // Hay tantas filas de tabla como equipos (si no, el cuadro es alfabético).
  tableComplete: boolean
  bracket: ProvisionalBracket
  playoffSeries: PlayoffSeriesForAdmin[]
  onDirtyChange: DirtyReporter
  teams: TeamForAdmin[]
  slotSchedules: PlayoffSlotSchedule[]
  onSlotSaved: (slot: PlayoffSlotSchedule) => void
  forms: Record<string, SeriesForm>
  savingId: string | null
  // El cuadro se está recargando: los botones que crean partido quedan deshabilitados.
  refreshing: boolean
  feedback: Record<string, SaveFeedback | undefined>
  onFormChange: (seriesId: string, updater: (prev: SeriesForm) => SeriesForm) => void
  onSaveSeries: (seriesId: string, homeTeamId: string, awayTeamId: string) => void
  // Crea o reprograma la serie; refresca solo si salió bien y devuelve el
  // resultado para que la tarjeta muestre el error.
  scheduleSeries: (params: Parameters<typeof upsertPlayoffSeries>[0]) => Promise<ActionResult>
  // Cambia el día y la hora de una serie ya cargada de cuartos (que no pasa por upsertPlayoffSeries).
  rescheduleSeries: (seriesId: string, date: string, time: string) => Promise<ActionResult>
}

function blankSeriesForm(): SeriesForm {
  return {
    isGeneralWalkover: false,
    walkoverWinnerId: null,
    courts: [blankCourt(), blankCourt(), blankCourt()],
    saved: false,
    touched: false,
  }
}

type PlayoffPhase = PlayoffSeriesForAdmin["phase"]

function PlayoffMatchCard({
  ctx,
  label,
  description,
  existing,
  defaultHomeTeamId,
  defaultAwayTeamId,
  phase,
  placement,
  matchNumber,
}: {
  ctx: MatchContext
  label: string
  description: string
  existing?: PlayoffSeriesForAdmin
  defaultHomeTeamId: string
  defaultAwayTeamId: string
  phase: PlayoffPhase
  placement?: { fromPosition: number; size: 2 | 3 }
  // Lugar del cuadro (semifinal 1 o 2; final y 3.er puesto, 1): habilita el
  // horario del cruce. Los partidos por puesto no lo tienen.
  matchNumber?: number
}) {
  const slotPhase = phase === "semifinal" || phase === "final" || phase === "third_place" ? phase : null
  const slot = slotPhase && matchNumber ? findSlotSchedule(ctx.slotSchedules, slotPhase, matchNumber) : undefined
  // Sin serie, el partido se crea solo con fase regular terminada, tabla
  // completa y el par que da el cuadro. Con serie no se bloquea nada.
  // Mismo motivo que da el servidor (matchBlockReason).
  const matchup =
    defaultHomeTeamId && defaultAwayTeamId
      ? findBracketMatchup(ctx.bracket, ctx.playoffSeries, phase, defaultHomeTeamId, defaultAwayTeamId)
      : "pending"
  const blockReason = existing
    ? null
    : matchBlockReason({
        regularPhaseComplete: ctx.regularPhaseComplete,
        tableComplete: ctx.tableComplete,
        status: matchup,
      })
  const nameOf = (id: string) => ctx.teams.find((t) => t.id === id)?.name ?? ""
  return (
    <SFOrFinalCard
      slotControl={
        !existing && slotPhase && matchNumber ? (
          <SlotScheduleControl
            categoryId={ctx.categoryId}
            phase={slotPhase}
            matchNumber={matchNumber}
            saved={slot}
            onSaved={ctx.onSlotSaved}
            onDirtyChange={ctx.onDirtyChange}
          />
        ) : undefined
      }
      dirtyKey={existing?.id ?? `${phase}-${matchNumber ?? label}`}
      onDirtyChange={ctx.onDirtyChange}
      refreshing={ctx.refreshing}
      blockReason={blockReason}
      slotSchedule={slot}
      label={label}
      description={description}
      existing={existing}
      defaultHomeTeamId={defaultHomeTeamId}
      defaultAwayTeamId={defaultAwayTeamId}
      defaultHomeTeamName={nameOf(defaultHomeTeamId)}
      defaultAwayTeamName={nameOf(defaultAwayTeamId)}
      homePlayers={existing?.homeTeam.players ?? []}
      awayPlayers={existing?.awayTeam.players ?? []}
      form={ctx.forms[existing?.id ?? ""] ?? blankSeriesForm()}
      saving={existing !== undefined && ctx.savingId === existing.id}
      feedback={existing ? ctx.feedback[existing.id] : undefined}
      onFormChange={(updater) => {
        if (existing) ctx.onFormChange(existing.id, updater)
      }}
      onScheduleSave={(date, time, homeId, awayId) => {
        // Una serie de cuartos que quedó fuera del cuadro solo cambia de día y hora.
        if (phase === "quarterfinal") {
          return existing
            ? ctx.rescheduleSeries(existing.id, date, time)
            : Promise.resolve({ success: false, error: "Los cuartos se crean desde su tarjeta del cuadro." })
        }
        return ctx.scheduleSeries({
          categoryId: ctx.categoryId,
          phase,
          placement,
          homeTeamId: homeId,
          awayTeamId: awayId,
          scheduledDate: date,
          scheduledTime: time,
          existingSeriesId: existing?.id,
        })
      }}
      onResultSave={() => {
        if (existing) ctx.onSaveSeries(existing.id, existing.homeTeam.id, existing.awayTeam.id)
      }}
    />
  )
}

const vs = (s: PlayoffSeriesForAdmin) => `${s.homeTeam.name} vs ${s.awayTeam.name}`

function SemiFinalAndFinalSection({
  bracket,
  playoffSeries,
  ctx,
}: {
  bracket: ProvisionalBracket
  playoffSeries: PlayoffSeriesForAdmin[]
  ctx: MatchContext
}) {
  const semis = adminSemifinalSeries(bracket, playoffSeries)
  const finalExisting = playoffSeries.find((s) => s.phase === "final")
  const thirdPlaceExisting = playoffSeries.find((s) => s.phase === "third_place")

  // Ganadores y perdedores de las semis; en final directa salen del cuadro.
  const sf1 = seriesOutcome(semis[0])
  const sf2 = seriesOutcome(semis[1])
  const { directFinal, directThirdPlace } = bracket

  const finalHomeId = directFinal ? directFinal.home.team.id : (sf1.winner?.id ?? "")
  const finalAwayId = directFinal ? directFinal.away.team.id : (sf2.winner?.id ?? "")
  const thirdHomeId = directThirdPlace ? directThirdPlace.home.team.id : (sf1.loser?.id ?? "")
  const thirdAwayId = directThirdPlace ? directThirdPlace.away.team.id : (sf2.loser?.id ?? "")

  const finalDescription = finalExisting
    ? vs(finalExisting)
    : directFinal
      ? `${directFinal.home.team.name} vs ${directFinal.away.team.name}`
      : sf1.winner && sf2.winner
        ? `${sf1.winner.name} vs ${sf2.winner.name}`
        : "Ganador semifinal 1 vs ganador semifinal 2"
  const thirdDescription = thirdPlaceExisting
    ? vs(thirdPlaceExisting)
    : directThirdPlace
      ? `${directThirdPlace.home.team.name} vs ${directThirdPlace.away.team.name}`
      : sf1.loser && sf2.loser
        ? `${sf1.loser.name} vs ${sf2.loser.name}`
        : "Perdedor semifinal 1 vs perdedor semifinal 2"

  // En final directa con menos de 4 equipos no hay 3.er puesto.
  const showThirdPlace = bracket.format !== "two_team" || !!directThirdPlace || !!thirdPlaceExisting

  return (
    <div className="space-y-4">
      {bracket.semifinals.length > 0 && (
        <>
          <Separator />
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Semifinales</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {bracket.semifinals.map((sf) => {
              const existing = semis[sf.matchNumber - 1]
              const homeId = existing?.homeTeam.id ?? resolveSemifinalSide(bracket, sf.home)?.team.id ?? ""
              const awayId = existing?.awayTeam.id ?? resolveSemifinalSide(bracket, sf.away)?.team.id ?? ""
              return (
                <PlayoffMatchCard
                  key={`sf${sf.matchNumber}-${homeId}-${awayId}`}
                  ctx={ctx}
                  label={`Semifinal ${sf.matchNumber}`}
                  description={
                    existing
                      ? vs(existing)
                      : `${semifinalSideLabel(bracket, sf.home)} vs ${semifinalSideLabel(bracket, sf.away)}`
                  }
                  existing={existing}
                  defaultHomeTeamId={homeId}
                  defaultAwayTeamId={awayId}
                  phase="semifinal"
                  matchNumber={sf.matchNumber}
                />
              )
            })}
          </div>
        </>
      )}
      <Separator />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Final</h3>
          <PlayoffMatchCard
            key={`final-${finalExisting?.homeTeam.id ?? finalHomeId}-${finalExisting?.awayTeam.id ?? finalAwayId}`}
            ctx={ctx}
            label="Final"
            description={finalDescription}
            existing={finalExisting}
            defaultHomeTeamId={finalExisting?.homeTeam.id ?? finalHomeId}
            defaultAwayTeamId={finalExisting?.awayTeam.id ?? finalAwayId}
            phase="final"
            matchNumber={1}
          />
        </div>
        {showThirdPlace && (
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">3.º y 4.º puesto</h3>
            <PlayoffMatchCard
              key={`third-${thirdPlaceExisting?.homeTeam.id ?? thirdHomeId}-${thirdPlaceExisting?.awayTeam.id ?? thirdAwayId}`}
              ctx={ctx}
              label="3.º / 4.º"
              description={thirdDescription}
              existing={thirdPlaceExisting}
              defaultHomeTeamId={thirdPlaceExisting?.homeTeam.id ?? thirdHomeId}
              defaultAwayTeamId={thirdPlaceExisting?.awayTeam.id ?? thirdAwayId}
              phase="third_place"
              matchNumber={1}
            />
          </div>
        )}
      </div>
    </div>
  )
}

// Partidos por puesto de los equipos que quedan fuera del cuadro. En un
// triangular no se calculan posiciones finales: no hay regla de desempate.
function PlacementSection({
  bracket,
  playoffSeries,
  ctx,
}: {
  bracket: ProvisionalBracket
  playoffSeries: PlayoffSeriesForAdmin[]
  ctx: MatchContext
}) {
  if (bracket.placements.length === 0) return null
  return (
    <div className="space-y-4">
      <Separator />
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Partidos por puesto</h3>
      {bracket.placements.map((group) => {
        const size = group.teams.length === 3 ? 3 : 2
        return (
          <div key={group.fromPosition} className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-semibold text-foreground">{group.label}</p>
              {size === 3 && <Badge variant="outline" className="text-xs">Todos contra todos</Badge>}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {group.matches.map((m) => {
                const existing = findPlacementSeries(playoffSeries, m.home.team.id, m.away.team.id)
                const homeId = existing?.homeTeam.id ?? m.home.team.id
                const awayId = existing?.awayTeam.id ?? m.away.team.id
                return (
                  <PlayoffMatchCard
                    key={`placement-${group.fromPosition}-${m.home.team.id}-${m.away.team.id}`}
                    ctx={ctx}
                    label={`${m.home.seed}.º vs ${m.away.seed}.º`}
                    description={existing ? vs(existing) : `${m.home.team.name} vs ${m.away.team.name}`}
                    existing={existing}
                    defaultHomeTeamId={homeId}
                    defaultAwayTeamId={awayId}
                    phase="placement"
                    placement={{ fromPosition: group.fromPosition, size }}
                  />
                )
              })}
            </div>
            {size === 3 && (
              <p className="text-xs text-muted-foreground">
                Cada equipo juega con los otros dos. El panel no calcula las posiciones finales del triangular.
              </p>
            )}
          </div>
        )
      })}
    </div>
  )
}

// Series de fase final que no encajan en el cuadro actual (cambió la tabla o el
// formato después de crearlas, o hay una segunda final o 3.er puesto). Se
// pueden reprogramar y cargar o corregir su resultado, pero no crear de nuevo.
const ORPHAN_PHASE_LABEL: Record<PlayoffPhase, string> = {
  quarterfinal: "Cuartos de final",
  semifinal: "Semifinal",
  final: "Final",
  third_place: "3.º y 4.º puesto",
  placement: "Partido por puesto",
}

function OrphanSeriesSection({
  bracket,
  playoffSeries,
  ctx,
}: {
  bracket: ProvisionalBracket
  playoffSeries: PlayoffSeriesForAdmin[]
  ctx: MatchContext
}) {
  const orphans = unmatchedPlayoffSeries(bracket, playoffSeries)
  if (orphans.length === 0) return null
  return (
    <div className="space-y-4">
      <Separator />
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Series cargadas que no corresponden al cuadro actual
      </h3>
      <p className="text-sm text-muted-foreground">
        Esto puede pasar si cambió la tabla de posiciones o el formato después de crear el partido. Podés
        cambiarles el día y la hora y cargar o corregir el resultado.
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {orphans.map((s) => (
          <PlayoffMatchCard
            key={s.id}
            ctx={ctx}
            label={ORPHAN_PHASE_LABEL[s.phase]}
            description={vs(s)}
            existing={s}
            defaultHomeTeamId={s.homeTeam.id}
            defaultAwayTeamId={s.awayTeam.id}
            phase={s.phase}
          />
        ))}
      </div>
    </div>
  )
}

// ─── Semifinal / final card (schedule + result editor) ───────────────────────────────

function SFOrFinalCard({
  label,
  description,
  existing,
  defaultHomeTeamId,
  defaultAwayTeamId,
  defaultHomeTeamName,
  defaultAwayTeamName,
  homePlayers,
  awayPlayers,
  form,
  saving,
  feedback,
  onFormChange,
  onScheduleSave,
  onResultSave,
  slotControl,
  slotSchedule,
  dirtyKey,
  onDirtyChange,
  refreshing,
  blockReason,
}: {
  onDirtyChange: DirtyReporter
  // Identifica la tarjeta en el registro de cambios sin guardar.
  dirtyKey: string
  // El cuadro se está recargando: no se puede crear el partido hasta que llegue.
  refreshing: boolean
  // Motivo por el que todavía no se puede crear el partido (null = se puede, o ya existe).
  blockReason: string | null
  // Horario del cruce (solo sin serie): control y valor para precargar el día y la hora.
  slotControl?: ReactNode
  slotSchedule?: PlayoffSlotSchedule
  label: string
  description: string
  existing?: PlayoffSeriesForAdmin
  // El par sale siempre del cuadro: no se eligen equipos.
  defaultHomeTeamId: string
  defaultAwayTeamId: string
  defaultHomeTeamName: string
  defaultAwayTeamName: string
  homePlayers: PlayerInfo[]
  awayPlayers: PlayerInfo[]
  form: SeriesForm
  saving: boolean
  feedback?: SaveFeedback
  onFormChange: (updater: (prev: SeriesForm) => SeriesForm) => void
  onScheduleSave: (date: string, time: string, homeTeamId: string, awayTeamId: string) => Promise<ActionResult>
  onResultSave: () => void
}) {
  const defaultDate = existing ? (existing.scheduledDate ?? "") : (slotSchedule?.scheduledDate ?? "")
  const defaultTime = hhmm(existing ? existing.scheduledTime : slotSchedule?.scheduledTime)
  const [date, setDate] = useState(defaultDate)
  const [time, setTime] = useState(defaultTime)
  const hasSeries = !!existing
  const lastDate = useRef(defaultDate)
  const lastTime = useRef(defaultTime)
  const [scheduleSaving, setScheduleSaving] = useState(false)
  const [scheduleError, setScheduleError] = useState<string | null>(null)
  const [showResult, setShowResult] = useState(false)
  const fieldsId = useId()
  // Día u hora tipeados que todavía no se guardaron.
  // Un formulario de creación que no se muestra no cuenta como cambio sin guardar.
  const showScheduleForm = hasSeries || !blockReason
  useReportDirty(
    onDirtyChange,
    `match-${dirtyKey}-schedule`,
    showScheduleForm && (date !== defaultDate || time !== defaultTime),
  )

  useEffect(() => {
    // Con serie manda la serie. Sin serie, el campo sigue al horario del cruce
    // mientras tenga lo último que se precargó; lo que el admin tipeó se respeta.
    // Los valores previos se capturan ANTES de pisar los refs: los updaters de
    // setState corren después y no pueden leer el ref ya actualizado.
    const prevDate = lastDate.current
    const prevTime = lastTime.current
    lastDate.current = defaultDate
    lastTime.current = defaultTime
    setDate((cur) => (hasSeries ? defaultDate : nextPrefill({ current: cur, lastDefault: prevDate, nextDefault: defaultDate })))
    setTime((cur) => (hasSeries ? defaultTime : nextPrefill({ current: cur, lastDefault: prevTime, nextDefault: defaultTime })))
  }, [defaultDate, defaultTime, hasSeries])

  // El par sale del cuadro (o de la serie ya creada).
  const effectiveHomeId = existing ? existing.homeTeam.id : defaultHomeTeamId
  const effectiveAwayId = existing ? existing.awayTeam.id : defaultAwayTeamId
  const effectiveHomeName = existing ? existing.homeTeam.name : defaultHomeTeamName
  const effectiveAwayName = existing ? existing.awayTeam.name : defaultAwayTeamName

  const canCreate = !existing && !blockReason && !!defaultHomeTeamId && !!defaultAwayTeamId && defaultHomeTeamId !== defaultAwayTeamId
  const canSchedule = !!date && (existing ? true : canCreate)

  async function handleScheduleSave() {
    if (!canSchedule) return
    setScheduleSaving(true)
    setScheduleError(null)
    try {
      const result = await onScheduleSave(date, time, effectiveHomeId, effectiveAwayId)
      if (!result.success) setScheduleError(result.error ?? UNEXPECTED_SCHEDULE_ERROR)
    } catch (e) {
      console.error("No se pudo guardar el día y la hora del playoff", e)
      setScheduleError(UNEXPECTED_SCHEDULE_ERROR)
    } finally {
      setScheduleSaving(false)
    }
  }

  return (
    <div className="space-y-3 rounded-xl border border-border p-3">
      <div className="flex items-center gap-2">
        <Badge variant="outline" className="text-xs">{label}</Badge>
        {existing?.status === "completed" && (
          <Badge className="text-xs bg-primary text-primary-foreground">Jugado</Badge>
        )}
        {existing?.scheduledDate && existing?.status !== "completed" && (
          <Badge className="text-xs bg-primary/10 text-primary hover:bg-primary/10">Programado</Badge>
        )}
      </div>

      {/* Sin partido: primero el horario del cruce y después crear el partido. */}
      {slotControl}

      {(existing || blockReason) && <p className="text-sm text-muted-foreground">{description}</p>}

      {!showScheduleForm && blockReason && <CreationBlockedNote reason={blockReason} />}

      {showScheduleForm && (
      <ScheduleBox title={existing ? "Día y hora del partido" : "Crear el partido con equipos"}>
        {!existing && (
          <p className="text-sm font-medium text-foreground">
            {effectiveHomeName} <span className="text-muted-foreground">vs</span> {effectiveAwayName}
          </p>
        )}

        <DayTimeFields id={fieldsId} date={date} time={time} onDate={setDate} onTime={setTime} />
        <Button
          type="button"
          variant="outline"
          className="h-11 w-full"
          disabled={!canSchedule || scheduleSaving || (!existing && refreshing)}
          onClick={handleScheduleSave}
        >
          {scheduleSaving ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : existing ? (
            <Save className="size-4" aria-hidden />
          ) : (
            <Plus className="size-4" aria-hidden />
          )}
          {existing ? "Guardar día y hora" : "Crear partido con estos equipos"}
        </Button>
        {scheduleError && <ActionErrorMessage message={scheduleError} />}
        {existing?.scheduledDate && (
          <p className="text-xs text-muted-foreground">
            <Clock className="mr-1 inline size-3" aria-hidden />
            {formatDate(existing.scheduledDate)}
            {existing.scheduledTime ? ` ${formatTime(existing.scheduledTime)}` : ""}
          </p>
        )}
      </ScheduleBox>
      )}

      {existing && (
        <>
          <Button
            type="button"
            variant="outline"
            className="h-11 w-full"
            onClick={() => setShowResult((v) => !v)}
          >
            {showResult ? "Ocultar resultado" : "Cargar / editar resultado"}
          </Button>

          {showResult && (
            <PlayoffSeriesEditor
              homeTeamId={effectiveHomeId}
              awayTeamId={effectiveAwayId}
              homeTeamName={effectiveHomeName}
              awayTeamName={effectiveAwayName}
              homePlayers={homePlayers}
              awayPlayers={awayPlayers}
              form={form}
              saving={saving}
              feedback={feedback}
              onChange={onFormChange}
              onSave={onResultSave}
            />
          )}
        </>
      )}
    </div>
  )
}

// ─── Horario del cruce (antes de conocer los rivales) ────────────────────────

// Guarda el día y la hora de un lugar del cuadro que todavía no tiene serie.
// "Quitar horario" lo borra. Al crear la serie se precargan.
function SlotScheduleControl({
  categoryId,
  phase,
  matchNumber,
  saved,
  onSaved,
  onDirtyChange,
}: {
  categoryId: string
  phase: SlotPhase
  matchNumber: number
  saved?: PlayoffSlotSchedule
  onSaved: (slot: PlayoffSlotSchedule) => void
  onDirtyChange: DirtyReporter
}) {
  const savedDate = saved?.scheduledDate ?? ""
  const savedTime = hhmm(saved?.scheduledTime)
  const [date, setDate] = useState(savedDate)
  const [time, setTime] = useState(savedTime)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const idBase = `slot-${phase}-${matchNumber}`

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDate(savedDate)
    setTime(savedTime)
  }, [savedDate, savedTime])

  const changed = date !== savedDate || time !== savedTime
  const timeWithoutDate = !!time && !date
  useReportDirty(onDirtyChange, idBase, changed)

  // Sin fecha ni hora (null) borra el horario guardado.
  async function save(scheduledDate: string | null, scheduledTime: string | null) {
    setSaving(true)
    setError(null)
    setMessage(null)
    try {
      const result = await setPlayoffSlotSchedule({ categoryId, phase, matchNumber, scheduledDate, scheduledTime })
      if (!result.success) {
        setError(result.error ?? UNEXPECTED_SLOT_ERROR)
        return
      }
      onSaved({ phase, matchNumber, scheduledDate, scheduledTime: scheduledTime ? hhmm(scheduledTime) : null })
      setMessage(scheduledDate ? "Horario publicado en el sitio." : "Horario del cruce borrado.")
    } catch (e) {
      console.error("No se pudo guardar el horario del cruce", e)
      setError(UNEXPECTED_SLOT_ERROR)
    } finally {
      setSaving(false)
    }
  }

  return (
    <ScheduleBox title="Publicar día y hora (rivales a confirmar)">
      <p className="text-xs text-muted-foreground">Publica solo el día y la hora; no crea el partido.</p>
      <DayTimeFields
        id={idBase}
        date={date}
        time={time}
        onDate={(v) => { setDate(v); setMessage(null) }}
        onTime={(v) => { setTime(v); setMessage(null) }}
      />
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button
          type="button"
          variant="outline"
          className="h-11 w-full sm:flex-1"
          disabled={saving || !changed || !date}
          onClick={() => save(date || null, time || null)}
        >
          {saving ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Save className="size-4" aria-hidden />}
          {saving ? "Guardando…" : "Publicar día y hora"}
        </Button>
        {saved && (
          <Button
            type="button"
            variant="ghost"
            className="h-11 w-full sm:w-auto"
            disabled={saving}
            onClick={() => save(null, null)}
          >
            Quitar horario
          </Button>
        )}
      </div>
      {timeWithoutDate && <p className="text-xs text-muted-foreground">Para cargar una hora hace falta el día.</p>}
      {error && <ActionErrorMessage message={error} />}
      <p role="status" className="text-xs text-primary empty:hidden">{message ?? ""}</p>
    </ScheduleBox>
  )
}

// ─── Playoff Series Editor (same logic as SeriesEditor in result-loader) ─────

function PlayoffSeriesEditor({
  homeTeamId,
  awayTeamId,
  homeTeamName,
  awayTeamName,
  homePlayers,
  awayPlayers,
  form,
  saving,
  feedback,
  onChange,
  onSave,
}: {
  homeTeamId: string
  awayTeamId: string
  homeTeamName: string
  awayTeamName: string
  homePlayers: PlayerInfo[]
  awayPlayers: PlayerInfo[]
  form: SeriesForm
  saving: boolean
  feedback?: SaveFeedback
  onChange: (updater: (prev: SeriesForm) => SeriesForm) => void
  onSave: () => void
}) {
  const editorId = useId()
  // "Guardado ✓" solo después de guardar en esta sesión y hasta que se edite.
  const justSaved = form.saved && feedback?.status === "saved"
  const homeCourts = form.courts.filter((c) => c.winnerTeamId === homeTeamId).length
  const awayCourts = form.courts.filter((c) => c.winnerTeamId === awayTeamId).length
  const decided = homeCourts >= 2 || awayCourts >= 2
  const allSet = form.isGeneralWalkover
    ? !!form.walkoverWinnerId
    : form.courts.every((c) => c.winnerTeamId !== null)
  const winner =
    homeCourts > awayCourts ? homeTeamName : awayCourts > homeCourts ? awayTeamName : null

  function setCourt(i: number, patch: Partial<CourtForm>) {
    onChange((prev) => {
      const courts = [...prev.courts] as SeriesForm["courts"]
      courts[i] = { ...courts[i], ...patch }
      return { ...prev, courts, saved: false, touched: true }
    })
  }

  function setGeneralWo(teamId: string | null) {
    onChange((prev) => {
      if (!teamId) {
        // Las canchas vuelven a estar en blanco (se conservan los jugadores
        // asignados): si quedaran con W.O., el servidor rechaza el guardado.
        const courts = prev.courts.map((c) => ({
          ...blankCourt(),
          homePlayer1Id: c.homePlayer1Id,
          homePlayer2Id: c.homePlayer2Id,
          awayPlayer1Id: c.awayPlayer1Id,
          awayPlayer2Id: c.awayPlayer2Id,
        })) as SeriesForm["courts"]
        return { ...prev, isGeneralWalkover: false, walkoverWinnerId: null, courts, saved: false, touched: true }
      }
      const courts = prev.courts.map((c) => ({
        ...c,
        winnerTeamId: teamId,
        wo: true,
        score: "W.O.",
      })) as SeriesForm["courts"]
      return { ...prev, isGeneralWalkover: true, walkoverWinnerId: teamId, courts, saved: false, touched: true }
    })
  }

  return (
    <div className="space-y-4 pt-2 border-t border-border">
      {!form.isGeneralWalkover && (
        <div className="flex items-center gap-3 rounded-xl bg-secondary/50 px-4 py-2.5">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Resultado</span>
          <span className="font-heading text-xl font-extrabold text-foreground">
            {homeCourts}<span className="px-1 text-muted-foreground">–</span>{awayCourts}
          </span>
          {decided && winner && (
            <Badge className="ml-auto gap-1 bg-primary/10 text-primary hover:bg-primary/10">
              <Trophy className="size-3" aria-hidden />Gana {winner}
            </Badge>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-border p-3">
        <span className="flex items-center gap-1.5 text-sm font-medium text-foreground">
          <ShieldAlert className="size-4 text-accent" aria-hidden />W.O. general
        </span>
        <div className="ml-auto flex flex-wrap gap-2">
          <Button type="button" className="h-11"
            variant={form.walkoverWinnerId === homeTeamId ? "default" : "outline"}
            onClick={() => setGeneralWo(form.walkoverWinnerId === homeTeamId ? null : homeTeamId)}>
            {homeTeamName}
          </Button>
          <Button type="button" className="h-11"
            variant={form.walkoverWinnerId === awayTeamId ? "default" : "outline"}
            onClick={() => setGeneralWo(form.walkoverWinnerId === awayTeamId ? null : awayTeamId)}>
            {awayTeamName}
          </Button>
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        {form.courts.map((court, i) => (
          <div key={i} className="space-y-3 rounded-xl border border-border border-l-4 border-l-winter bg-card p-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <MapPin className="size-3.5 text-winter" aria-hidden />Cancha {i + 1}
              </span>
              <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-foreground">
                <Checkbox
                  checked={court.wo}
                  disabled={!canMarkCourtWalkover(i + 1) && !court.wo}
                  title={canMarkCourtWalkover(i + 1) ? undefined : "El WO de cancha es siempre la cancha 3"}
                  onCheckedChange={(v) => setCourt(i, { wo: v === true, score: v === true ? "W.O." : "" })}
                />W.O.
              </label>
            </div>

            <PlayerPairSelector label={homeTeamName} tone="primary" players={homePlayers} courtNumber={i + 1}
              value={[court.homePlayer1Id, court.homePlayer2Id]}
              onChange={([p1, p2]) => setCourt(i, { homePlayer1Id: p1, homePlayer2Id: p2 })} />
            <PlayerPairSelector label={awayTeamName} tone="accent" players={awayPlayers} courtNumber={i + 1}
              value={[court.awayPlayer1Id, court.awayPlayer2Id]}
              onChange={([p1, p2]) => setCourt(i, { awayPlayer1Id: p1, awayPlayer2Id: p2 })} />

            <div className="space-y-1.5">
              <Label htmlFor={`${editorId}-score-${i}`} className="text-xs text-muted-foreground">Resultado de la cancha {i + 1}</Label>
              <Input id={`${editorId}-score-${i}`} value={court.score} placeholder="6-4 6-3" disabled={court.wo}
                onChange={(e) => setCourt(i, { score: e.target.value })} className={FIELD} />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Button type="button"
                variant={court.winnerTeamId === homeTeamId ? "default" : "outline"}
                onClick={() => setCourt(i, { winnerTeamId: homeTeamId })} className="h-auto min-h-11 whitespace-normal py-1 text-xs">
                Gana {homeTeamName}
              </Button>
              <Button type="button"
                variant={court.winnerTeamId === awayTeamId ? "default" : "outline"}
                onClick={() => setCourt(i, { winnerTeamId: awayTeamId })} className="h-auto min-h-11 whitespace-normal py-1 text-xs">
                Gana {awayTeamName}
              </Button>
            </div>
          </div>
        ))}
      </div>

      <Separator />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {allSet
            ? form.isGeneralWalkover
              ? "W.O. general marcado."
              : "Las 3 canchas tienen ganador."
            : `Faltan ${form.courts.filter((c) => c.winnerTeamId === null).length} cancha(s) por definir.`}
        </p>
        <Button type="button" disabled={!allSet || saving} onClick={onSave}
          className="h-11 bg-primary text-primary-foreground hover:bg-primary/90">
          {saving ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : justSaved ? null : form.saved ? (
            <Check className="size-4" aria-hidden />
          ) : (
            <Save className="size-4" aria-hidden />
          )}
          {saving ? "Guardando…" : justSaved ? "Guardado ✓" : form.saved ? "Actualizar" : "Guardar resultado"}
        </Button>
      </div>
      {/* El anuncio para lectores de pantalla está en PlayoffManager: al guardar
          se recargan los datos y este editor se desmonta. */}
      {feedback?.status === "error" && (
        <ActionErrorMessage message={feedback.message} className="justify-end text-right" />
      )}
      {justSaved && feedback?.status === "saved" && feedback.warning && (
        <InlineError className="justify-end text-right">{feedback.warning}</InlineError>
      )}
    </div>
  )
}

// ─── Shared sub-components ────────────────────────────────────────────────────

function SeedBadge({ seed }: { seed: number }) {
  return (
    <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-bold text-muted-foreground">
      {seed}.º
    </span>
  )
}

const NULL_VALUE = "__null__"

function PlayerPairSelector({
  label,
  tone,
  players,
  courtNumber,
  value,
  onChange,
}: {
  label: string
  courtNumber: number
  tone: "primary" | "accent"
  players: PlayerInfo[]
  value: [string | null, string | null]
  onChange: (v: [string | null, string | null]) => void
}) {
  const baseId = useId()
  return (
    <div className="space-y-1.5">
      <span
        className={cn(
          "inline-block rounded-md px-2 py-0.5 text-xs font-semibold",
          tone === "primary" ? "bg-primary/10 text-primary" : "bg-accent/15 text-accent-dark"
        )}
      >
        {label}
      </span>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {([0, 1] as const).map((idx) => (
          <Select
            key={idx}
            value={value[idx] ?? NULL_VALUE}
            onValueChange={(v) => {
              const next: [string | null, string | null] = [...value] as [string | null, string | null]
              next[idx] = v === NULL_VALUE ? null : v
              onChange(next)
            }}
          >
            {/* El nombre accesible une la etiqueta y el jugador elegido. */}
            <SelectTrigger aria-labelledby={`${baseId}-label-${idx} ${baseId}-value-${idx}`} className={`${FIELD} w-full`}>
              <span id={`${baseId}-label-${idx}`} className="sr-only">{`Jugador ${idx + 1} de ${label}, cancha ${courtNumber}:`}</span>
              <SelectValue id={`${baseId}-value-${idx}`} placeholder="Sin asignar">
                {(value[idx] != null ? players.find((p) => p.id === value[idx])?.displayName : undefined) ?? (
                  <SelectPlaceholder>Sin asignar</SelectPlaceholder>
                )}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NULL_VALUE}>Sin asignar</SelectItem>
              {players.map((p) => (
                <SelectItem key={p.id} value={p.id}>{p.displayName}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        ))}
      </div>
    </div>
  )
}
