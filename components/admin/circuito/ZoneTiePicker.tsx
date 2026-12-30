"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { AlertCircle, CheckCircle2 } from "lucide-react"
import { resolveCircuitoZoneTieAction } from "@/app/actions/circuito"
import { InlineError, Notice } from "@/components/admin/states"
import { Button } from "@/components/ui/button"
import type { ZoneTieChoice } from "@/lib/circuito/zoneTable"
import type { ZoneTieView } from "@/lib/circuito/zoneTies"
import { LostResultsWarning } from "./LostResultsWarning"
import { SeedSelects } from "./SeedPicker"

type SaveResult = { ok: true } | { ok: false; error: string; lostResults?: string[] }
type Save = (choice: ZoneTieChoice, confirmedLoss: boolean) => Promise<SaveResult>

interface Props {
  ties: readonly ZoneTieView[]
  names: Record<string, string>
  // Para qué es cada puesto: "pasa a la final", "campeón".
  prizes: readonly [string, string]
  migrationMessage: string | null // falta la migración: no se puede guardar
}

/** Empates de tres o más en el primero o el segundo puesto de una zona (S5): elige el organizador. */
export function ZoneTiePicker({ ties, save, ...shared }: Props & { save: Save }) {
  return (
    <div className="mb-6 grid gap-4">
      {ties.map((view) => (
        // Con otros empatados es otro empate: arranca sin nada elegido.
        <TieCard key={`${view.zone}:${[...view.tie.ids].sort().join()}`} view={view} save={save} {...shared} />
      ))}
    </div>
  )
}

const joinNames = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} y ${names.at(-1)}` : names.join(""))

function TieCard({ view, names, prizes, migrationMessage, save }: Omit<Props, "ties"> & { view: ZoneTieView; save: Save }) {
  const router = useRouter()
  const { ids, places, pickedIds } = view.tie
  const [editing, setEditing] = useState(false)
  const [picked, setPicked] = useState<string[]>(pickedIds ?? [])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [lostResults, setLostResults] = useState<string[] | null>(null)

  const zone = view.zone === "unica" ? "la zona" : `la Zona ${view.zone}`
  const nameOf = (id: string) => names[id] ?? "?"
  const label = (place: number) => `${place}.º puesto, ${prizes[place - 1]}`

  async function submit(confirmedLoss: boolean) {
    setBusy(true)
    setError("")
    const result = await save({ tiedIds: ids, pickedIds: picked }, confirmedLoss)
    setBusy(false)
    setLostResults(null)
    if (result.ok) {
      setEditing(false)
      router.refresh()
    } else if (result.lostResults) setLostResults(result.lostResults)
    else setError(result.error)
  }

  if (pickedIds && !editing) {
    return (
      <section className="flex flex-wrap items-center gap-3 rounded-lg border-l-4 border-win bg-win-soft px-4 py-3.5">
        <CheckCircle2 className="size-5 shrink-0 text-win" aria-hidden />
        <div className="min-w-0 flex-1 basis-60">
          <h2 className="font-bold">Empate definido en {zone}</h2>
          <p className="text-sm [overflow-wrap:anywhere]">
            {pickedIds.map((id, i) => `${places[i]}.º puesto: ${nameOf(id)}`).join(". ")}.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setPicked(pickedIds)
            setEditing(true)
          }}
          className="min-h-11 border-border-strong px-5 font-bold"
        >
          Cambiar
        </Button>
      </section>
    )
  }

  return (
    <section className="grid gap-4 rounded-lg border-l-4 border-pending bg-pending-soft p-4 text-foreground">
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 size-5 shrink-0" aria-hidden />
        <div className="min-w-0">
          <h2 className="font-bold">Empate en {zone}: elegí el orden</h2>
          <p className="text-sm">
            <span className="font-semibold [overflow-wrap:anywhere]">{joinNames(ids.map(nameOf))}</span> terminaron iguales en
            partidos ganados, sets y games.
            {!pickedIds && " Hasta que elijas, la web dice «Empate, a definir» y nadie ocupa esos puestos."}
          </p>
        </div>
      </div>
      <SeedSelects
        firstSeed={places[0]}
        labelOf={label}
        slots={places.length}
        entrants={ids.map((id) => ({ id, name: nameOf(id) }))}
        picked={picked}
        onChange={(next) => {
          setPicked(next)
          setLostResults(null)
        }}
        disabled={busy || !!migrationMessage}
      />
      {migrationMessage && <Notice variant="error" title={migrationMessage} />}
      {error && <InlineError>{error}</InlineError>}
      {lostResults ? (
        <LostResultsWarning
          results={lostResults}
          busy={busy}
          onConfirm={() => void submit(true)}
          onCancel={() => setLostResults(null)}
        />
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            disabled={busy || !!migrationMessage || picked.length !== places.length}
            onClick={() => void submit(false)}
            className="min-h-11 px-5 font-bold"
          >
            {busy ? "Guardando..." : "Guardar el orden"}
          </Button>
          {editing && (
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => {
                setEditing(false)
                setError("")
              }}
              className="min-h-11 border-border-strong px-5 font-bold"
            >
              Cancelar
            </Button>
          )}
        </div>
      )}
    </section>
  )
}

/** Los de una categoría de un torneo mensual. */
export function MonthlyZoneTies({
  categoryId,
  editionSlug,
  categorySlug,
  ...props
}: Props & { categoryId: string; editionSlug: string; categorySlug: string }) {
  return (
    <ZoneTiePicker
      {...props}
      save={(choice, confirmedLoss) => resolveCircuitoZoneTieAction(categoryId, choice, editionSlug, categorySlug, confirmedLoss)}
    />
  )
}
