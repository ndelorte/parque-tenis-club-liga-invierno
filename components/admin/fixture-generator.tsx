"use client"

import { useMemo, useRef, useState } from "react"
import { ArrowDown, ArrowUp, Info, Loader2, Shuffle, Wand2, Trash2 } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { Notice } from "@/components/admin/states"
import {
  deleteRegularFixture,
  generateRegularFixture,
  type FixtureGeneratorState,
} from "@/app/actions/liga-fixture"
import { fixtureTotals, generateRoundRobin, type FixtureLegs } from "@/lib/liga/fixture/generateRoundRobin"
import { moveItem, shuffle } from "@/lib/liga/fixture/shuffle"

const FOCUS = "focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-accent"

const LEG_OPTIONS: { value: FixtureLegs; label: string; hint: string }[] = [
  { value: 1, label: "Solo ida", hint: "Cada equipo juega una vez contra cada rival." },
  { value: 2, label: "Ida y vuelta", hint: "Cada equipo juega dos veces contra cada rival, invirtiendo la localía." },
]

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`
}

// ——— Generar ———

export function FixtureGenerator({
  categoryId,
  state,
  onDone,
}: {
  categoryId: string
  state: FixtureGeneratorState
  onDone: (message: string, warning?: string) => void
}) {
  const [order, setOrder] = useState<string[]>(() => state.teams.map((t) => t.id))
  const [legs, setLegs] = useState<FixtureLegs>(2)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const confirmRef = useRef<HTMLDivElement>(null)

  const names = useMemo(() => new Map(state.teams.map((t) => [t.id, t.name])), [state.teams])
  const nameOf = (id: string | null) => (id ? (names.get(id) ?? "Equipo") : "")

  const canGenerate = order.length >= 2
  const plan = useMemo(() => (canGenerate ? generateRoundRobin(order, legs) : []), [canGenerate, order, legs])
  const totals = fixtureTotals(order.length, legs)

  function changeOrder(next: string[]) {
    setOrder(next)
    setConfirming(false)
    setError(null)
  }

  function changeLegs(next: FixtureLegs) {
    setLegs(next)
    setConfirming(false)
    setError(null)
  }

  function askConfirm() {
    setConfirming(true)
    setError(null)
    // El foco pasa al resumen para quien navega con teclado o lector de pantalla.
    setTimeout(() => confirmRef.current?.focus(), 0)
  }

  async function generate() {
    setBusy(true)
    setError(null)
    try {
      const result = await generateRegularFixture({ categoryId, legs, teamIds: order })
      if (!result.success) {
        setError(result.error)
        setConfirming(false)
        return
      }
      onDone(
        `Fixture generado: ${plural(result.roundsCreated, "fecha", "fechas")} y ${plural(result.seriesCreated, "serie", "series")} en ${state.categoryName}. Ahora cargá el día y la hora de cada serie.`,
      )
    } catch {
      setError("No se pudo generar el fixture. Revisá la conexión y probá de nuevo.")
      setConfirming(false)
    } finally {
      setBusy(false)
    }
  }

  if (!canGenerate) {
    return (
      <Card className="border-t-4 border-t-winter">
        <CardContent className="space-y-2 py-4">
          <h2 className="font-heading text-xl font-extrabold uppercase">Generar fixture</h2>
          <p className="text-sm">
            {state.categoryName} tiene {plural(state.teams.length, "equipo activo", "equipos activos")}. Hacen falta al
            menos 2 para armar el fixture.
          </p>
          <p className="text-sm text-muted-foreground">
            Sumá los equipos desde Inscripciones o Jugadores y volvé a esta pantalla.
          </p>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="border-t-4 border-t-winter">
      <CardContent className="space-y-5 py-4">
        <div>
          <h2 className="font-heading text-xl font-extrabold uppercase">Generar fixture</h2>
          <p className="mt-1 max-w-[60ch] text-sm text-muted-foreground">
            {state.categoryName} todavía no tiene fixture. Todos juegan contra todos. Las fechas y los cruces se crean
            sin día ni hora: eso lo cargás después, serie por serie.
          </p>
        </div>

        <div className="flex items-start gap-3 rounded-lg border-l-4 border-winter bg-secondary px-4 py-3 text-sm">
          <Info className="mt-0.5 size-5 shrink-0 text-winter" aria-hidden />
          <p>
            <strong>Antes de generar:</strong> con la inscripción cerrada, apenas una categoría tiene fixture el sitio
            deja de decir “estamos armando los cuadros” y muestra la liga en juego. Las categorías que todavía no tienen
            fixture se ven sin tabla ni fixture. Conviene generar todas las categorías seguidas.
          </p>
        </div>

        {/* Orden de los equipos */}
        <section aria-labelledby="fixture-orden" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 id="fixture-orden" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Equipos ({order.length}) y orden
            </h3>
            <Button
              type="button"
              variant="outline"
              onClick={() => changeOrder(shuffle(order))}
              disabled={busy}
              className={cn("min-h-11 px-4 font-bold", FOCUS)}
            >
              <Shuffle className="size-4" aria-hidden />
              Sortear orden
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">
            El orden define quién juega contra quién en cada fecha. Podés sortearlo o ajustarlo a mano.
          </p>
          <ol className="grid gap-2">
            {order.map((id, index) => (
              <li
                key={id}
                className="flex items-center gap-3 rounded-lg border border-border bg-background px-3 py-1.5"
              >
                <span className="w-6 shrink-0 text-center text-sm font-bold text-muted-foreground">{index + 1}</span>
                <span className="min-w-0 flex-1 break-words font-semibold">{nameOf(id)}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => changeOrder(moveItem(order, index, -1))}
                  disabled={busy || index === 0}
                  aria-label={`Subir a ${nameOf(id)}`}
                  className={cn("size-11 shrink-0", FOCUS)}
                >
                  <ArrowUp className="size-4" aria-hidden />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => changeOrder(moveItem(order, index, 1))}
                  disabled={busy || index === order.length - 1}
                  aria-label={`Bajar a ${nameOf(id)}`}
                  className={cn("size-11 shrink-0", FOCUS)}
                >
                  <ArrowDown className="size-4" aria-hidden />
                </Button>
              </li>
            ))}
          </ol>
        </section>

        {/* Vueltas */}
        <fieldset className="space-y-2" disabled={busy}>
          <legend className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Formato</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {LEG_OPTIONS.map((option) => (
              <label
                key={option.value}
                className={cn(
                  "flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border-[1.5px] px-3 py-2.5 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent",
                  legs === option.value ? "border-primary bg-brand-light" : "border-border bg-background",
                )}
              >
                <input
                  type="radio"
                  name="fixture-legs"
                  value={option.value}
                  checked={legs === option.value}
                  onChange={() => changeLegs(option.value)}
                  className="mt-1 size-4 shrink-0 accent-primary"
                />
                <span>
                  <span className="block font-bold">{option.label}</span>
                  <span className="block text-sm text-muted-foreground">{option.hint}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        {/* Vista previa */}
        <section aria-labelledby="fixture-preview" className="space-y-3">
          <h3 id="fixture-preview" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Vista previa · {plural(totals.rounds, "fecha", "fechas")} · {plural(totals.series, "serie", "series")}
          </h3>
          <p className="text-sm text-muted-foreground">En cada cruce, el primer equipo es el local.</p>
          <ol className="grid gap-3 sm:grid-cols-2">
            {plan.map((round) => (
              <li key={round.number} className="rounded-lg border border-border bg-background p-3">
                <p className="font-heading text-base font-bold">{round.name}</p>
                <ul className="mt-1.5 space-y-1 text-sm">
                  {round.series.map((s) => (
                    <li key={`${s.homeTeamId}-${s.awayTeamId}`}>
                      {nameOf(s.homeTeamId)} <span className="text-muted-foreground">vs</span> {nameOf(s.awayTeamId)}
                    </li>
                  ))}
                </ul>
                {round.byeTeamId && (
                  <p className="mt-2 text-sm font-semibold text-muted-foreground">Libre: {nameOf(round.byeTeamId)}</p>
                )}
              </li>
            ))}
          </ol>
        </section>

        {error && <Notice variant="error" title="No se pudo generar el fixture">{error}</Notice>}

        {confirming ? (
          <div
            ref={confirmRef}
            tabIndex={-1}
            className="grid gap-3 rounded-lg border border-border p-3 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <p className="font-semibold">
              Se crean {plural(totals.rounds, "fecha", "fechas")} y {plural(totals.series, "serie", "series")} en{" "}
              {state.categoryName}.
            </p>
            <p className="text-sm text-muted-foreground">
              Las series quedan sin día ni hora. Si la inscripción está cerrada, el sitio pasa a mostrar la liga en
              juego: las categorías sin fixture se ven sin tabla ni fixture hasta que las generes.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button type="button" onClick={generate} disabled={busy} className={cn("min-h-11 px-5 font-bold", FOCUS)}>
                {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
                Sí, generar fixture
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setConfirming(false)}
                disabled={busy}
                className={cn("min-h-11 px-5 font-bold", FOCUS)}
              >
                Cancelar
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" onClick={askConfirm} disabled={busy} className={cn("min-h-11 px-5 font-bold", FOCUS)}>
              <Wand2 className="size-4" aria-hidden />
              Generar fixture
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

// ——— Borrar para rehacer ———

export function FixtureReset({
  categoryId,
  state,
  onDone,
}: {
  categoryId: string
  state: FixtureGeneratorState
  onDone: (message: string, warning?: string) => void
}) {
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const confirmRef = useRef<HTMLDivElement>(null)

  if (state.hasResults) {
    return (
      <p className="text-sm text-muted-foreground">
        El fixture ya no se puede rehacer porque hay series con resultado cargado o en juego.
      </p>
    )
  }

  function askConfirm() {
    setConfirming(true)
    setError(null)
    setTimeout(() => confirmRef.current?.focus(), 0)
  }

  async function remove() {
    setBusy(true)
    setError(null)
    try {
      const result = await deleteRegularFixture({ categoryId })
      if (!result.success) {
        setError(result.error)
        setConfirming(false)
        return
      }
      onDone(`Fixture borrado en ${state.categoryName}. Ya podés generarlo de nuevo.`, result.warning)
    } catch {
      setError("No se pudo borrar el fixture. Revisá la conexión y probá de nuevo.")
      setConfirming(false)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-3 border-t border-border pt-4">
      {error && <Notice variant="error" title="No se pudo borrar el fixture">{error}</Notice>}

      {confirming ? (
        <div
          ref={confirmRef}
          tabIndex={-1}
          className="grid gap-3 rounded-lg border border-border p-3 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <p className="font-semibold">
            Se borran {plural(state.roundsCount, "fecha", "fechas")} y {plural(state.seriesCount, "serie", "series")} de{" "}
            {state.categoryName}, con los días y horas que hayas cargado.
          </p>
          <p className="text-sm text-muted-foreground">
            No se puede deshacer. La categoría deja de mostrarse en el sitio hasta que generes el fixture de nuevo.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={remove}
              disabled={busy}
              className={cn("min-h-11 px-5 font-bold text-loss", FOCUS)}
            >
              {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
              Sí, borrar fixture
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirming(false)}
              disabled={busy}
              className={cn("min-h-11 px-5 font-bold", FOCUS)}
            >
              Cancelar
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={askConfirm}
            disabled={busy}
            className={cn("min-h-11 px-5 font-bold", FOCUS)}
          >
            <Trash2 className="size-4" aria-hidden />
            Borrar fixture y volver a generar
          </Button>
          <p className="text-sm text-muted-foreground">Sirve para rehacer los cruces mientras no se haya jugado nada.</p>
        </div>
      )}
    </div>
  )
}
