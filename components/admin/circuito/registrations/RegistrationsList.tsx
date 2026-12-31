"use client"

import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { ChevronDown, Loader2 } from "lucide-react"
import { createCircuitoPlayerAction } from "@/app/actions/circuito"
import { ActionButton } from "@/components/admin/action-button"
import { REDRAW_WARNING } from "@/components/admin/circuito/ParticipantsPanel"
import { SeedTiePicker } from "@/components/admin/circuito/SeedPicker"
import { EmptyState, InlineError, Notice } from "@/components/admin/states"
import { Button } from "@/components/ui/button"
import type { SeedChoice, SeedTie } from "@/lib/circuito/drawSeeding"
import { lostScheduleMessage } from "@/lib/circuito/matchSchedule"
import type { PanelCategory, PanelEntry, PanelRegistration, RegistrationsPanelModel } from "@/lib/circuito/registration/panel"
import type { RegistrationStatus } from "@/lib/circuito/registration/types"
import { AR_TIME_ZONE } from "@/lib/dates/argentina"
import { withCreatedPlayers } from "@/lib/players/searchPlayers"
import type { NamedPlayer } from "@/lib/players/similarNames"
import { cn } from "@/lib/utils"
import { PlayerPick } from "./PlayerPick"
import { Mark, PromotionNotice } from "./PromotionNotice"
import { registrationActions, type RegistrationEvent, type RegistrationResult } from "./registrationEvent"

const STATUSES: { key: RegistrationStatus; tab: string; one: string; badge: string }[] = [
  { key: "pending", tab: "Pendientes", one: "Pendiente", badge: "bg-pending-soft text-foreground" },
  { key: "confirmed", tab: "Confirmadas", one: "Confirmada", badge: "bg-win-soft text-foreground" },
  { key: "rejected", tab: "Rechazadas", one: "Rechazada", badge: "bg-loss-soft text-foreground" },
]
const EMPTY: Record<RegistrationStatus, string> = {
  pending: "No hay inscripciones pendientes",
  confirmed: "No hay inscripciones confirmadas",
  rejected: "No hay inscripciones rechazadas",
}
const FAILED = "No se pudo guardar el cambio. Probá de nuevo."

const sentAt = new Intl.DateTimeFormat("es-AR", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23", // con "a. m." el servidor y el navegador no escriben el mismo espacio
  timeZone: AR_TIME_ZONE,
})

interface Feedback {
  ok: boolean
  title: string
  lines: string[]
  quiet?: boolean // no se lleva el foco: hay un empate para resolver
}

// Categoría que no se pudo confirmar porque hay que elegir quién va antes en el sorteo.
interface TiedEntry {
  registration: PanelRegistration
  entry: PanelEntry
  ties: SeedTie[]
}

interface Props {
  event: RegistrationEvent
  model: RegistrationsPanelModel
  players: NamedPlayer[]
}

/** Inscripciones de un torneo mensual o de un americano, por estado y por categoría. */
export function RegistrationsList({ event, model, players: initialPlayers }: Props) {
  const actions = registrationActions(event)
  const { categories, registrations, counts } = model
  const [status, setStatus] = useState<RegistrationStatus>("pending")
  const [openId, setOpenId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const feedbackRef = useRef<HTMLDivElement>(null)
  const [tied, setTied] = useState<TiedEntry[]>([])
  const filtersRef = useRef<HTMLDivElement>(null)
  // Inscripciones para las que ya se aceptó borrar días y horas: si después hay que resolver
  // un empate, no se vuelve a preguntar.
  const lossConfirmed = useRef(new Set<string>())
  // Fichas elegidas: la de quien se anotó vale para todo el envío (clave: id del
  // envío); la de cada compañero, para su categoría (clave: id de la inscripción).
  const [picked, setPicked] = useState<Record<string, NamedPlayer | null>>({})
  const [created, setCreated] = useState<NamedPlayer[]>([])
  const players = withCreatedPlayers(initialPlayers, created)
  const categoryById = new Map(categories.map((c) => [c.id, c]))

  function pick(key: string, player: NamedPlayer | null) {
    setPicked((prev) => ({ ...prev, [key]: player }))
    // El empate era con la ficha anterior.
    setTied((prev) => prev.filter((t) => t.registration.id !== key && t.entry.id !== key))
  }

  async function createPlayer(name: string, force = false) {
    const result = await createCircuitoPlayerAction(name, force)
    if (result.ok) setCreated((prev) => [...prev, result.player])
    return result
  }

  // La fila resuelta desaparece de la lista: el foco pasa al aviso, cuando ya está en la página.
  useEffect(() => {
    if (feedback && !feedback.quiet) feedbackRef.current?.focus()
  }, [feedback])

  async function run(action: () => Promise<Feedback | null>) {
    if (busy) return
    setBusy(true)
    setFeedback(null)
    const next = await action().catch((): Feedback => ({ ok: false, title: FAILED, lines: [] }))
    setBusy(false)
    if (next) setFeedback(next)
  }

  // Con `seedChoices` es el reintento de una categoría empatada: ya se avisó del sorteo nuevo.
  function confirmEntries(registration: PanelRegistration, entries: PanelEntry[], seedChoices?: SeedChoice[]) {
    const player = picked[registration.id]
    if (!player) return
    const drawn = entries.map((e) => categoryById.get(e.categoryId)!).filter((c) => c.hasBracket)
    if (!seedChoices && drawn.length > 0 && !confirm(`${drawn.map((c) => c.name).join(", ")}. ${REDRAW_WARNING}\n\n¿Confirmar y rehacer el cuadro?`)) return
    const send = (toSend: PanelEntry[]) =>
      actions.confirm(
        toSend.map((e) => ({
          entryId: e.id,
          categorySlug: categoryById.get(e.categoryId)!.slug,
          playerId: player.id,
          player2Id: picked[e.id]?.id ?? null,
          seedChoices,
          confirmedLoss: lossConfirmed.current.has(e.id),
        })),
      )
    void run(async () => {
      const response = await send(entries)
      if (!response.ok) return { ok: false, title: response.error, lines: [] }
      const nameOf = (entryId: string) => categoryById.get(entries.find((e) => e.id === entryId)!.categoryId)!.name
      let results = response.results
      // Las que borrarían partidos ya programados siguen pendientes: se pregunta y se repiten.
      const losing = results.flatMap((r) => (!r.ok && r.lostSchedule ? [{ id: r.entryId, matches: r.lostSchedule }] : []))
      const lost = losing.flatMap(({ id, matches }) => matches.map((m) => `${nameOf(id)}: ${m}`))
      if (lost.length > 0 && confirm(lostScheduleMessage(lost))) {
        losing.forEach(({ id }) => lossConfirmed.current.add(id))
        const retry = await send(entries.filter((e) => losing.some(({ id }) => id === e.id)))
        if (!retry.ok) return { ok: false, title: retry.error, lines: [] }
        results = results.map((r) => retry.results.find((again) => again.entryId === r.entryId) ?? r)
      }
      const failed = results.filter((r) => !r.ok)
      const newTies = results.flatMap((r) =>
        !r.ok && r.ties ? [{ registration, entry: entries.find((e) => e.id === r.entryId)!, ties: r.ties }] : [],
      )
      setTied((prev) => [...prev.filter((t) => !entries.some((e) => e.id === t.entry.id)), ...newTies])
      if (newTies.length === results.length) return null
      return {
        ok: failed.length === 0,
        quiet: newTies.length > 0,
        title:
          failed.length === 0
            ? `${registration.playerName}: ${entries.length === 1 ? "inscripción confirmada" : `${entries.length} inscripciones confirmadas`}`
            : failed.length === entries.length
              ? `${registration.playerName}: no se pudo confirmar`
              : `${registration.playerName}: se confirmaron ${entries.length - failed.length} de ${entries.length}`,
        lines: results.flatMap((r) => {
          if (!r.ok && r.ties) return [`${nameOf(r.entryId)}: falta elegir a los preclasificados.`]
          if (!r.ok) return [`${nameOf(r.entryId)}: ${r.error}`]
          return r.notice ? [`${nameOf(r.entryId)}: ${r.notice}`] : []
        }),
      }
    })
  }

  function rejectEntry(entry: PanelEntry) {
    const name = categoryById.get(entry.categoryId)!.name
    if (!confirm(`¿Rechazar la inscripción de ${entry.names} en ${name}? No se puede deshacer desde el panel.`)) return
    void run(async () => {
      const result = await actions.reject(entry.id)
      return result.ok
        ? { ok: true, title: `${entry.names}: inscripción rechazada`, lines: [name] }
        : { ok: false, title: result.error, lines: [] }
    })
  }

  function setPaid(entry: PanelEntry, paid: boolean) {
    void run(async () => {
      const result = await actions.setPaid(entry.id, paid)
      return result.ok ? null : { ok: false, title: result.error, lines: [] }
    })
  }

  function reopened(registration: PanelRegistration, entry: PanelEntry, result: RegistrationResult) {
    if (!result.ok) return setFeedback({ ok: false, title: result.error, lines: [] })
    // Se eligen de nuevo: las fichas que se habían elegido acá tampoco valen.
    setPicked((prev) => ({ ...prev, [registration.id]: null, [entry.id]: null }))
    setFeedback({
      ok: true,
      title: `${entry.names}: volvió a pendiente`,
      lines: [categoryById.get(entry.categoryId)!.name, ...(result.notice ? [result.notice] : [])],
    })
  }

  const groups = categories
    .map((category) => ({
      category,
      rows: registrations.flatMap((registration) =>
        registration.entries
          .filter((entry) => entry.categoryId === category.id && entry.status === status)
          .map((entry) => ({ registration, entry })),
      ),
    }))
    .filter((group) => group.rows.length > 0)

  return (
    <div className="grid gap-4">
      {tied.map(({ registration, entry, ties }) => (
        <SeedTiePicker
          key={`${entry.id}-${JSON.stringify(ties)}`}
          title={`${entry.names} en ${categoryById.get(entry.categoryId)!.name}: hay un empate en el Ranking que cambia a los preclasificados`}
          ties={ties}
          submitLabel="Confirmar con este orden"
          busy={busy}
          onSubmit={(choices) => confirmEntries(registration, [entry], choices)}
          onCancel={() => {
            setTied((prev) => prev.filter((t) => t.entry.id !== entry.id))
            filtersRef.current?.focus()
          }}
        />
      ))}
      <div ref={filtersRef} tabIndex={-1} role="group" aria-label="Qué inscripciones ver" className="grid grid-cols-3 gap-2 sm:flex">
        {STATUSES.map(({ key, tab }) => (
          <button
            key={key}
            type="button"
            aria-pressed={status === key}
            onClick={() => {
              setStatus(key)
              setOpenId(null)
            }}
            className="press min-h-11 rounded-md border-[1.5px] border-border-strong bg-card px-0.5 py-1 text-sm font-bold leading-tight min-[360px]:px-2 min-[360px]:text-[15px] focus-visible:outline-3 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-accent aria-pressed:border-brand aria-pressed:bg-brand aria-pressed:text-brand-foreground sm:px-4"
          >
            {tab} <span className="tabular-nums">({counts[key]})</span>
          </button>
        ))}
      </div>

      {groups.length === 0 ? (
        <EmptyState title={registrations.length === 0 ? "Todavía no hay inscripciones" : EMPTY[status]}>
          {registrations.length === 0 && "Cuando alguien se inscriba desde la web, aparece acá."}
        </EmptyState>
      ) : (
        groups.map(({ category, rows }) => (
          <section key={category.id} aria-labelledby={`insc-${category.id}`} className="grid gap-2">
            <div className="flex flex-wrap items-end justify-between gap-x-4">
              <h3 id={`insc-${category.id}`} className="font-heading text-xl font-extrabold uppercase leading-tight">
                {category.name}
              </h3>
              {event.type === "monthly" ? (
                <Link
                  href={`/panel-circuito/mensual/${event.slug}/${category.slug}`}
                  className="inline-flex min-h-11 items-center text-sm font-semibold text-accent underline underline-offset-4"
                >
                  {category.participants} {category.participants === 1 ? "inscripto" : "inscriptos"}
                  <span className="sr-only"> en {category.name}: ver la categoría</span>
                </Link>
              ) : (
                <p className="text-sm text-muted-foreground">Confirmados: {category.participants}</p>
              )}
            </div>
            <ul role="list" className="grid gap-2">
              {rows.map(({ registration, entry }) => (
                <li key={entry.id} className="rounded-lg border border-border bg-card">
                  <EntryRow
                    entry={entry}
                    registration={registration}
                    busy={busy}
                    expanded={openId === entry.id}
                    onToggle={() => setOpenId(openId === entry.id ? null : entry.id)}
                    onPaid={(paid) => setPaid(entry, paid)}
                    undo={
                      entry.status === "confirmed" &&
                      actions.reopen && (
                        <ActionButton
                          label="Volver a pendiente"
                          about={`la inscripción de ${entry.names} en ${category.name}`}
                          pendingLabel="Guardando..."
                          variant="outline"
                          confirmText={`${entry.names}, ${category.name}. Se borra con qué ficha se confirmó y hay que elegirla de nuevo en Pendientes. El contacto, «Pagó» y los resultados no cambian.`}
                          run={() => {
                            setFeedback(null)
                            return actions.reopen!(entry.id)
                          }}
                          onResult={(result) => reopened(registration, entry, result)}
                        />
                      )
                    }
                  />
                  {entry.status === "pending" && openId === entry.id && (
                    <div id={`revisar-${entry.id}`} className="border-t border-border p-3.5 sm:p-4">
                      <Review
                        registration={registration}
                        first={entry}
                        categoryById={categoryById}
                        players={players}
                        picked={picked}
                        onPick={pick}
                        onCreate={createPlayer}
                        onConfirm={(entries) => confirmEntries(registration, entries)}
                        onReject={rejectEntry}
                        busy={busy}
                      />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))
      )}

      <div
        ref={feedbackRef}
        tabIndex={-1}
        className="sticky bottom-3 z-20 rounded-lg shadow-md empty:hidden focus-visible:outline-3 focus-visible:outline-solid focus-visible:outline-accent"
      >
        {feedback && (
          <Notice variant={feedback.ok ? "ok" : "error"} title={feedback.title}>
            {feedback.lines.length > 0 && (
              <ul>
                {feedback.lines.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            )}
          </Notice>
        )}
      </div>
    </div>
  )
}

function EntryRow({
  entry,
  registration,
  busy,
  expanded,
  onToggle,
  onPaid,
  undo,
}: {
  entry: PanelEntry
  registration: PanelRegistration
  busy: boolean
  expanded: boolean
  onToggle: () => void
  onPaid: (paid: boolean) => void
  undo: React.ReactNode
}) {
  const badge = STATUSES.find((s) => s.key === entry.status)!
  return (
    <div className="grid gap-2 p-3.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-4 sm:p-4">
      <div className="grid min-w-0 gap-1">
        <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="min-w-0 font-bold [overflow-wrap:anywhere]">{entry.names}</span>
          <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-bold", badge.badge)}>{badge.one}</span>
        </p>
        <p className="text-sm text-muted-foreground">
          <span className="font-semibold text-foreground">{registration.contactPhone}</span>
          {" · "}
          {sentAt.format(new Date(registration.createdAt))}
          {registration.entries.length > 1 && ` · ${registration.entries.length} categorías en el envío`}
        </p>
        {entry.participantName && (
          <p className="text-sm">
            Inscripto como <span className="font-semibold">{entry.participantName}</span>
          </p>
        )}
        {entry.participantMissing && <Mark>Confirmada, pero no figura vinculada a ningún inscripto: fijate si está en la lista de la categoría.</Mark>}
        {entry.duplicates.length > 0 && (
          <Mark>
            {entry.partnerName ? "Posible pareja repetida" : "Posible persona repetida"}: también se anotó{" "}
            {entry.duplicates.map((names) => `«${names}»`).join(", ")}.
          </Mark>
        )}
        <PromotionNotice names={entry.promoted} />
      </div>
      {/* La confirmación de «Volver a pendiente» ocupa el ancho de la fila. */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 sm:has-[[role=group]]:col-span-full">
        <label className="flex min-h-11 cursor-pointer items-center gap-2.5 font-semibold">
          <input
            type="checkbox"
            checked={entry.paid}
            // Sin `disabled`: al deshabilitarla mientras guarda se perdería el foco. run() ignora el doble toque.
            aria-disabled={busy}
            onChange={(e) => onPaid(e.target.checked)}
            className="size-5 accent-[var(--color-brand,currentColor)] aria-disabled:opacity-50"
          />
          Pagó<span className="sr-only">: {entry.names}</span>
        </label>
        {entry.status === "pending" && (
          <Button
            type="button"
            variant="outline"
            aria-expanded={expanded}
            aria-controls={expanded ? `revisar-${entry.id}` : undefined}
            onClick={onToggle}
            className="min-h-11 border-border-strong px-4 font-bold"
          >
            Revisar<span className="sr-only"> la inscripción de {entry.names}</span>
            <ChevronDown className={cn("size-4 transition-transform motion-reduce:transition-none", expanded && "rotate-180")} aria-hidden />
          </Button>
        )}
        {undo}
      </div>
    </div>
  )
}

// Un envío pendiente: con qué ficha se vincula cada persona y qué se hace con cada
// categoría. La que se abrió va primero; las demás del envío, debajo.
function Review({
  registration,
  first,
  categoryById,
  players,
  picked,
  onPick,
  onCreate,
  onConfirm,
  onReject,
  busy,
}: {
  registration: PanelRegistration
  first: PanelEntry
  categoryById: Map<string, PanelCategory>
  players: NamedPlayer[]
  picked: Record<string, NamedPlayer | null>
  onPick: (key: string, player: NamedPlayer | null) => void
  onCreate: Parameters<typeof PlayerPick>[0]["onCreate"]
  onConfirm: (entries: PanelEntry[]) => void
  onReject: (entry: PanelEntry) => void
  busy: boolean
}) {
  const player = picked[registration.id] ?? null
  const pending = [first, ...registration.entries.filter((e) => e.status === "pending" && e.id !== first.id)]
  const partnerOf = (entry: PanelEntry) => picked[entry.id] ?? null
  const ready = (entry: PanelEntry) => {
    const partner = partnerOf(entry)
    return !!player && (!categoryById.get(entry.categoryId)!.isDoubles || (!!partner && partner.id !== player.id))
  }

  return (
    <div className="grid gap-5">
      <PlayerPick
        writtenName={registration.playerName}
        suggestions={registration.suggestions}
        players={players}
        value={player}
        onChange={(p) => onPick(registration.id, p)}
        onCreate={onCreate}
        disabled={busy}
      />
      <ul role="list" className="grid gap-3">
        {pending.map((entry) => {
          const category = categoryById.get(entry.categoryId)!
          const partner = partnerOf(entry)
          // Con la ficha elegida, el aviso es sobre ella; si no, sobre las sugeridas.
          const people = [
            ...(player ? [player] : registration.suggestions.players),
            ...(partner ? [partner] : entry.partnerSuggestions.players),
          ].filter((p) => category.promotionIds.includes(p.id))
          return (
            <li key={entry.id} className="grid gap-3 rounded-md border border-border bg-surface p-3.5">
              <p className="font-bold">{category.name}</p>
              {category.isDoubles && (
                <PlayerPick
                  writtenName={entry.partnerName ?? "compañero sin nombre"}
                  suggestions={entry.partnerSuggestions}
                  players={players}
                  excludeId={player?.id}
                  value={partner}
                  onChange={(p) => onPick(entry.id, p)}
                  onCreate={onCreate}
                  disabled={busy}
                />
              )}
              {partner && partner.id === player?.id && <InlineError>Elegiste la misma ficha para los dos.</InlineError>}
              <PromotionNotice names={[...new Set(people.map((p) => p.displayName))]} />
              {category.hasBracket && <Mark>{REDRAW_WARNING}</Mark>}
              <div className="flex flex-wrap gap-2">
                <Button type="button" disabled={busy || !ready(entry)} onClick={() => onConfirm([entry])} className="min-h-11 px-5 font-bold">
                  Confirmar<span className="sr-only"> {category.name}</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => onReject(entry)}
                  className="min-h-11 border-border-strong px-5 font-bold"
                >
                  Rechazar<span className="sr-only"> {category.name}</span>
                </Button>
              </div>
            </li>
          )
        })}
      </ul>
      <div className="grid gap-2">
        {pending.length > 1 && (
          <Button
            type="button"
            disabled={busy || !pending.every(ready)}
            onClick={() => onConfirm(pending)}
            className="min-h-11 justify-self-start px-5 font-bold"
          >
            {busy && <Loader2 className="animate-spin" size={16} aria-hidden />}
            Confirmar todo el envío ({pending.length} categorías)
          </Button>
        )}
        {!pending.every(ready) && (
          <p className="text-sm text-muted-foreground">Para confirmar, elegí la ficha de cada persona.</p>
        )}
      </div>
    </div>
  )
}
