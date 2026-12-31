"use client"

import { useId, useState } from "react"
import { ChevronDown, X } from "lucide-react"
import { createCircuitoPlayerAction } from "@/app/actions/circuito"
import { saveAmericanoResultsAction } from "@/app/actions/circuito-americanos"
import { useUnsavedWarning } from "@/components/admin/circuito/useUnsavedWarning"
import { FOCUS } from "@/components/admin/focus"
import { PlayerCombobox } from "@/components/admin/PlayerCombobox"
import { EmptyState, InlineError, Notice } from "@/components/admin/states"
import { Button } from "@/components/ui/button"
import {
  championWarning,
  EMPTY_DRAFT,
  focusAfterRemoving,
  hasUnsavedResults,
  publishWarnings,
  repeatedPlayers,
  resultRow,
  STEP_OPTIONS,
  toResults,
  withDraft,
  type ResultRow,
  type ResultsDraft,
} from "@/lib/circuito/americanoPanel"
import { publishProblem, type AmericanoKind, type AmericanoStep } from "@/lib/circuito/americanos"
import { withCreatedPlayers } from "@/lib/players/searchPlayers"
import type { NamedPlayer } from "@/lib/players/similarNames"
import { cn } from "@/lib/utils"
import { PublishResults } from "./PublishResults"
import { SaveButton } from "./SaveButton"
import { useSave } from "./useSave"

export interface ResultsCategory {
  id: string
  name: string
  rows: ResultRow[] // lo guardado
}

interface Props {
  americano: { id: string; date: string; kind: AmericanoKind; published: boolean }
  today: string
  categories: ResultsCategory[]
  unreadEntrants?: boolean // no se pudieron leer las inscripciones: no se sabe quién está confirmado
  players: NamedPlayer[]
}

/** Resultados de cada categoría y su publicación. */
export function ResultsForm({ americano, today, categories, unreadEntrants = false, players: initialPlayers }: Props) {
  const [drafts, setDrafts] = useState<Record<string, ResultsDraft>>({})
  const [created, setCreated] = useState<NamedPlayer[]>([])
  const players = withCreatedPlayers(initialPlayers, created)
  const shown = categories.map((c) => ({ ...c, shownRows: withDraft(c.rows, drafts[c.id] ?? EMPTY_DRAFT) }))
  const unsaved = shown.some((c) => hasUnsavedResults(c.rows, c.shownRows))
  useUnsavedWarning(unsaved, "Hay resultados sin guardar.")

  async function createPlayer(name: string, force = false) {
    const result = await createCircuitoPlayerAction(name, force)
    if (result.ok) setCreated((prev) => [...prev, result.player])
    return result
  }

  const withResults = categories.filter((c) => c.rows.some((r) => r.step)).length
  const { id, date, kind, published } = americano
  return (
    <>
      {categories.length === 0 ? (
        <EmptyState title="Todavía no hay categorías">Elegí las categorías del americano para cargar sus resultados.</EmptyState>
      ) : (
        <>
          <p className="max-w-[70ch] text-muted-foreground">
            Elegí hasta dónde llegó cada uno. Varios pueden compartir el mismo escalón. Quien queda sin escalón no se guarda ni suma
            puntos.
            {kind !== "single" && " Los puntos son para cada jugador de la pareja."}
          </p>
          {published && (
            <p className="rounded-lg border-l-4 border-pending bg-pending-soft px-4 py-3 text-sm font-semibold">
              Este americano ya está publicado: lo que guardes cambia enseguida el Ranking y la Carrera.
            </p>
          )}
          {unreadEntrants && (
            <Notice variant="error" title="No se pudieron leer los confirmados">
              La lista muestra solo los resultados ya guardados. Actualizá la página para volver a intentar.
            </Notice>
          )}
          {shown.map((category) => (
            <CategoryResults
              key={category.id}
              category={category}
              rows={category.shownRows}
              isPair={kind !== "single"}
              unreadEntrants={unreadEntrants}
              startsOpen={categories.length === 1}
              players={players}
              onCreatePlayer={createPlayer}
              onChange={(change) =>
                setDrafts((prev) => ({ ...prev, [category.id]: change ? change(prev[category.id] ?? EMPTY_DRAFT) : EMPTY_DRAFT }))
              }
            />
          ))}
        </>
      )}
      <PublishResults
        americanoId={id}
        kind={kind}
        published={published}
        problem={
          unsaved
            ? "Hay resultados sin guardar: guardalos o descartalos antes de publicar."
            : publishProblem({ kind, date, categories: categories.length, withResults }, today)
        }
        warnings={publishWarnings(categories)}
      />
    </>
  )
}

function CategoryResults({
  category,
  rows,
  isPair,
  unreadEntrants,
  startsOpen,
  players,
  onCreatePlayer,
  onChange,
}: {
  category: ResultsCategory
  rows: ResultRow[] // con los cambios sin guardar
  isPair: boolean
  unreadEntrants: boolean
  startsOpen: boolean
  players: NamedPlayer[]
  onCreatePlayer: Parameters<typeof PlayerCombobox>[0]["onCreate"]
  onChange: (change: ((draft: ResultsDraft) => ResultsDraft) | null) => void // null: descartar
}) {
  const id = useId()
  const state = useSave()
  const unsaved = hasUnsavedResults(category.rows, rows)
  const repeated = repeatedPlayers(rows)
  const warning = championWarning(rows)
  const loaded = rows.filter((r) => r.step).length
  const selectId = (key: string) => `${id}-${key}`
  const saveId = `${id}-guardar`
  const noEntrants = unreadEntrants ? "No se pudieron leer los confirmados" : "Sin confirmados"
  // El botón usado desaparece de la página: el foco pasa a otro.
  const focusOn = (elementId: string) => requestAnimationFrame(() => document.getElementById(elementId)?.focus())

  function change(update: (draft: ResultsDraft) => ResultsDraft) {
    state.changed()
    onChange(update)
  }
  const setStep = (key: string, step: AmericanoStep | null) =>
    change((draft) => ({ ...draft, steps: { ...draft.steps, [key]: step } }))

  function add(entrant: NamedPlayer[]) {
    const row = resultRow(entrant)
    if (!rows.some((r) => r.key === row.key)) {
      change((draft) => ({
        steps: { ...draft.steps, [row.key]: null },
        added: [...draft.added.filter((r) => r.key !== row.key), row],
        removed: draft.removed.filter((key) => key !== row.key),
      }))
    }
    // Agregado o ya en la lista, lo que sigue es elegirle el escalón.
    focusOn(selectId(row.key))
  }

  function remove(key: string) {
    change((draft) => ({ ...draft, removed: [...draft.removed, key] }))
    const next = focusAfterRemoving(rows, key)
    focusOn(next ? selectId(next) : saveId)
  }

  return (
    <details open={startsOpen || undefined} className="group rounded-lg border border-border bg-card">
      <summary className="press flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-lg px-4 py-2.5 focus-visible:outline-3 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-accent [&::-webkit-details-marker]:hidden">
        <span className="grid min-w-0">
          <h3 className="font-heading text-xl font-extrabold uppercase leading-tight">{category.name}</h3>
          <span className="text-sm text-muted-foreground">
            {rows.length === 0 ? noEntrants : `${loaded} de ${rows.length} con escalón`}
            {unsaved && <span className="font-bold text-foreground"> · Sin guardar</span>}
          </span>
        </span>
        <ChevronDown
          className="size-5 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none"
          aria-hidden
        />
      </summary>
      <form
        className="grid gap-4 border-t border-border p-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (unsaved && repeated.length === 0) void state.save(() => saveAmericanoResultsAction(category.id, toResults(rows)))
        }}
      >
        {rows.length === 0 ? (
          <p className="text-muted-foreground">
            {unreadEntrants
              ? "No se pudieron leer los confirmados de esta categoría."
              : `No hay ${isPair ? "parejas confirmadas" : "jugadores confirmados"} en esta categoría. Podés agregar a quienes jugaron.`}
          </p>
        ) : (
          <ul role="list" className="divide-y divide-border">
            {rows.map((row) => (
              <li key={row.key} className="grid gap-1.5 py-2.5 sm:grid-cols-[minmax(0,1fr)_17rem] sm:items-center sm:gap-4">
                <div className="flex min-w-0 items-center justify-between gap-2">
                  <label htmlFor={selectId(row.key)} className="grid min-w-0 [overflow-wrap:anywhere]">
                    <span className="font-bold">{row.name}</span>
                    {!row.registered && <span className="text-sm text-muted-foreground">No se inscribió</span>}
                  </label>
                  {!row.registered && (
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => remove(row.key)}
                      className={cn("size-11 shrink-0 p-0", FOCUS)}
                    >
                      <X className="size-4" aria-hidden />
                      <span className="sr-only">Sacar a {row.name} de la lista</span>
                    </Button>
                  )}
                </div>
                <select
                  id={selectId(row.key)}
                  value={row.step ?? ""}
                  onChange={(e) => setStep(row.key, (e.target.value || null) as AmericanoStep | null)}
                  className={cn(
                    "h-11 w-full min-w-0 rounded-md border border-border-strong bg-card px-2.5 text-base focus-visible:outline-3 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-accent",
                    row.step ? "font-semibold text-foreground" : "text-muted-foreground",
                  )}
                >
                  <option value="">Sin escalón: no suma</option>
                  {STEP_OPTIONS.map((step) => (
                    <option key={step.id} value={step.id}>
                      {step.label}
                    </option>
                  ))}
                </select>
              </li>
            ))}
          </ul>
        )}

        <AddEntrant isPair={isPair} players={players} onAdd={add} onCreatePlayer={onCreatePlayer} categoryName={category.name} />

        <p role="status" className="rounded-md border-l-4 border-pending bg-pending-soft px-3 py-2.5 text-sm font-semibold empty:hidden">
          {warning && `${warning} Es solo un aviso: se puede guardar igual.`}
        </p>
        {repeated.length > 0 && (
          <InlineError>
            {repeated.join(", ")}: {repeated.length === 1 ? "figura" : "figuran"} en dos parejas con escalón. Dejá una sola.
          </InlineError>
        )}
        <SaveButton
          id={saveId}
          state={state}
          unsaved={unsaved}
          blocked={repeated.length > 0}
          extra={
            unsaved && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  state.changed()
                  onChange(null)
                  focusOn(saveId)
                }}
                className={cn("min-h-11 border-border-strong px-5 font-bold", FOCUS)}
              >
                Descartar cambios
              </Button>
            )
          }
        >
          Guardar resultados
          <span className="sr-only"> de {category.name}</span>
        </SaveButton>
      </form>
    </details>
  )
}

// Quien jugó sin inscribirse: un jugador o una pareja, con el buscador de fichas del panel.
function AddEntrant({
  isPair,
  players,
  onAdd,
  onCreatePlayer,
  categoryName,
}: {
  isPair: boolean
  players: NamedPlayer[]
  onAdd: (entrant: NamedPlayer[]) => void
  onCreatePlayer: Parameters<typeof PlayerCombobox>[0]["onCreate"]
  categoryName: string
}) {
  const [picked, setPicked] = useState<(NamedPlayer | null)[]>([null, null])
  const [turn, setTurn] = useState(0) // vacía los buscadores después de agregar
  const fields = isPair ? ["Primer jugador", "Segundo jugador"] : ["Jugador"]
  const chosen = picked.slice(0, fields.length).filter((p) => p !== null)
  const ready = chosen.length === fields.length
  return (
    <fieldset className="grid min-w-0 gap-2 rounded-md bg-surface p-3.5">
      <legend className="float-left mb-1 font-bold">
        {isPair ? "Agregar una pareja que no se inscribió" : "Agregar un jugador que no se inscribió"}
        <span className="sr-only"> en {categoryName}</span>
      </legend>
      {/* Opciones y botones del buscador de al menos 44 px, para el celular. */}
      <div className="clear-both grid gap-2 sm:flex sm:flex-wrap [&_[role=alert]_button]:min-h-11 [&_[role=option]]:flex [&_[role=option]]:min-h-11 [&_[role=option]]:items-center">
        {fields.map((label, i) => (
          <PlayerCombobox
            key={`${turn}-${label}`}
            players={players}
            excludeIds={picked.flatMap((p, j) => (p && j !== i ? [p.id] : []))}
            onChange={(_, player) => setPicked((prev) => prev.map((p, j) => (j === i ? (player ?? null) : p)))}
            onCreate={onCreatePlayer}
            placeholder={isPair ? label : "Escribí nombre o apellido"}
            label={isPair ? `${label} de la pareja` : "Jugador que no se inscribió"}
            inputClassName="h-11 border-border-strong pr-11 text-base"
            clearClassName="right-0 top-0 flex size-11 translate-y-0 items-center justify-center p-0"
          />
        ))}
        <Button
          type="button"
          variant="outline"
          aria-disabled={!ready}
          onClick={() => {
            if (!ready) return
            onAdd(chosen)
            setPicked([null, null])
            setTurn(turn + 1)
          }}
          className={cn(
            "min-h-11 justify-self-start border-border-strong bg-card px-5 font-bold aria-disabled:cursor-not-allowed aria-disabled:opacity-50",
            FOCUS,
          )}
        >
          Agregar
        </Button>
      </div>
    </fieldset>
  )
}
