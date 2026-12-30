"use client"

import { useState } from "react"
import { setRaceExclusionAction } from "@/app/actions/circuito-registrations"
import { InlineError } from "@/components/admin/states"
import { Button } from "@/components/ui/button"
import type { RaceControl as RaceControlModel, RaceControlRow } from "@/lib/circuito/raceExclusions"

interface Props {
  race: RaceControlModel
  raceSlug: string // la categoría en el Ranking
  year: number
  editionSlug: string
  categorySlug: string
}

/** Quiénes clasifican hoy al Master en una categoría, y sacar o devolver a uno (I12). */
export function RaceControl({ race, raceSlug, year, editionSlug, categorySlug }: Props) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  async function change(player: RaceControlRow, excluded: boolean) {
    if (busy) return
    if (
      excluded &&
      !confirm(`¿Sacar a ${player.name} de la Carrera ${year} de esta categoría? Pasa el siguiente. Los puntos no se borran y lo podés devolver.`)
    )
      return
    setBusy(true)
    setError("")
    const result = await setRaceExclusionAction({ playerId: player.playerId, raceSlug, year, excluded, editionSlug, categorySlug }).catch(
      () => ({ ok: false as const, error: "No se pudo guardar el cambio. Probá de nuevo." }),
    )
    setBusy(false)
    if (!result.ok) setError(result.error)
  }

  const row = (player: RaceControlRow, excluded: boolean, position?: string) => (
    <li key={player.playerId} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
      {position && <span className="w-8 shrink-0 text-center font-bold tabular-nums text-muted-foreground">{position}</span>}
      <span className="min-w-0 flex-1 basis-40">
        <span className="font-semibold">{player.name}</span>{" "}
        <span className="whitespace-nowrap text-sm text-muted-foreground">{player.points} pts</span>
      </span>
      <Button
        type="button"
        variant="outline"
        disabled={busy}
        onClick={() => void change(player, !excluded)}
        className="min-h-11 border-border-strong px-4 font-bold"
      >
        {excluded ? "Devolver a la Carrera" : "Sacar"}
        <span className="sr-only">: {player.name}</span>
      </Button>
    </li>
  )

  return (
    <section aria-labelledby="carrera" className="mt-10 rounded-lg border border-border bg-card p-4">
      <h2 id="carrera" className="font-heading text-xl font-bold uppercase">
        Carrera {year}: clasifican al Master
      </h2>
      <p className="mb-2 mt-1 max-w-[70ch] text-sm text-muted-foreground">
        Si alguien ascendió y con los puntos de esta categoría sigue entre los 8, podés dejarlo o sacarlo. Al sacarlo pasa el
        siguiente. Sus puntos no se borran ni se trasladan, y sigue en el Ranking de 12 meses.
      </p>
      {race.qualifiers.length > 0 ? (
        <ol className="divide-y divide-border">{race.qualifiers.map((p) => row(p, false, `${p.position}.º`))}</ol>
      ) : (
        <p className="text-sm">Nadie sumó puntos todavía en {year}.</p>
      )}
      {race.qualifiers.some((p) => p.tied) && (
        <p className="mt-2 text-sm font-semibold">
          Empate en el puesto {race.qualifiers.find((p) => p.tied)!.position}: lo define el organizador.
        </p>
      )}
      {race.excluded.length > 0 && (
        <>
          <h3 className="mt-4 font-bold">Fuera de esta Carrera</h3>
          <ul role="list" className="divide-y divide-border">
            {race.excluded.map((p) => row(p, true))}
          </ul>
        </>
      )}
      {error && <InlineError className="mt-3">{error}</InlineError>}
    </section>
  )
}
