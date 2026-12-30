"use client"

import { useEffect, useRef } from "react"
import { PlayerCombobox } from "@/components/admin/PlayerCombobox"
import { Button } from "@/components/ui/button"
import type { PlayerSuggestions } from "@/lib/circuito/registration/suggestPlayers"
import type { NamedPlayer } from "@/lib/players/similarNames"
import type { createCircuitoPlayerAction } from "@/app/actions/circuito"

// Con qué ficha se vincula a una persona anotada (I5). Sugiere las más parecidas al
// nombre que escribió, pero no elige ninguna: hasta que el admin toca una, busca
// otra o crea una nueva, no se puede confirmar.
export function PlayerPick({
  writtenName,
  suggestions,
  players,
  excludeId,
  value,
  onChange,
  onCreate,
  disabled,
}: {
  writtenName: string
  suggestions: PlayerSuggestions
  players: NamedPlayer[]
  excludeId?: string
  value: NamedPlayer | null
  onChange: (player: NamedPlayer | null) => void
  onCreate: (name: string, force?: boolean) => ReturnType<typeof createCircuitoPlayerAction>
  disabled: boolean
}) {
  // Lo que se tocó para elegir o cambiar la ficha desaparece: el foco pasa a
  // «Cambiar» o, al volver a elegir, al grupo.
  const groupRef = useRef<HTMLDivElement>(null)
  const changeRef = useRef<HTMLButtonElement>(null)
  const shownId = useRef(value?.id)
  useEffect(() => {
    if (shownId.current === value?.id) return
    shownId.current = value?.id
    if (document.activeElement === document.body) (changeRef.current ?? groupRef.current)?.focus()
  }, [value?.id])

  const offered = suggestions.players.filter((p) => p.id !== excludeId)
  return (
    <div
      ref={groupRef}
      tabIndex={-1}
      role="group"
      aria-label={`Ficha de ${writtenName}`}
      className="grid min-w-0 gap-2 focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-accent"
    >
      <p className="text-sm">
        <span className="text-muted-foreground">Se anotó como </span>
        <span className="font-bold [overflow-wrap:anywhere]">{writtenName}</span>
      </p>
      {value ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md bg-win-soft px-3 py-1.5">
          <p className="min-w-0 flex-1 basis-40">
            Ficha: <span className="font-bold">{value.displayName}</span>
          </p>
          <Button
            ref={changeRef}
            type="button"
            variant="outline"
            disabled={disabled}
            onClick={() => onChange(null)}
            className="min-h-11 px-4 font-bold"
          >
            Cambiar<span className="sr-only"> la ficha de {writtenName}</span>
          </Button>
        </div>
      ) : (
        <>
          {offered.length > 0 ? (
            <div className="grid gap-1.5">
              <p className="text-sm text-muted-foreground">
                {offered.length > 1 ? "Fichas parecidas, primero la más parecida:" : "Ficha más parecida:"}
              </p>
              <div className="flex flex-wrap gap-2">
                {offered.map((p) => (
                  <Button
                    key={p.id}
                    type="button"
                    variant="outline"
                    disabled={disabled}
                    onClick={() => onChange(p)}
                    className="h-auto min-h-11 whitespace-normal border-border-strong px-4 text-left font-bold"
                  >
                    Usar «{p.displayName}»
                  </Button>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {suggestions.tooMany ? "Hay varias fichas parecidas: buscá la que corresponde." : "No hay una ficha parecida."}
            </p>
          )}
          <div className="grid gap-1.5">
            <p className="text-sm text-muted-foreground">Buscar otra ficha o crear una nueva:</p>
            <PlayerCombobox
              players={players}
              onChange={(_, player) => onChange(player ?? null)}
              onCreate={onCreate}
              placeholder="Escribí nombre o apellido"
              label={`Buscar otra ficha o crear una nueva para ${writtenName}`}
              initialQuery={writtenName}
              excludeIds={excludeId ? [excludeId] : []}
              inputClassName="h-11 border-border-strong pr-11 text-base"
              clearClassName="right-0 top-0 flex size-11 translate-y-0 items-center justify-center p-0"
            />
          </div>
        </>
      )}
    </div>
  )
}
