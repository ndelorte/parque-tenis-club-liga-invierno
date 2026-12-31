"use client"

import Link from "next/link"
import { useMemo, useState } from "react"
import { FOCUS } from "@/components/admin/focus"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { plural } from "@/lib/circuito/tournamentLanding"
import { coinsText } from "@/lib/parque-coin/statement"
import { searchPlayers } from "@/lib/players/searchPlayers"

export interface CoinPlayerRow {
  id: string
  displayName: string
  coins: number
  hasMovements: boolean
}

const SHOWN = 30

/** Sin buscar, los que tienen movimientos; buscando, también los demás: se les puede sumar a mano. */
export function CoinPlayers({ players }: { players: CoinPlayerRow[] }) {
  const [query, setQuery] = useState("")
  const [all, setAll] = useState(false)
  const found = useMemo(
    () => (query.trim() ? searchPlayers(players, query, players.length) : players.filter((p) => p.hasMovements)),
    [players, query],
  )
  const shown = all ? found : found.slice(0, SHOWN)
  return (
    <div className="grid gap-3">
      <div className="grid gap-1.5">
        <Label htmlFor="buscar-jugador">Buscar jugador</Label>
        <Input
          id="buscar-jugador"
          type="search"
          value={query}
          placeholder="Nombre o apellido"
          onChange={(e) => setQuery(e.target.value)}
          className="min-h-11 max-w-md border-border-strong bg-card text-base"
        />
      </div>
      <p role="status" className="text-sm text-muted-foreground">
        {found.length === 0
          ? query.trim()
            ? "Ningún jugador con ese nombre."
            : "Todavía nadie tiene movimientos. Buscá a un jugador para ver su ficha."
          : query.trim()
            ? plural(found.length, "jugador", "jugadores")
            : `${plural(found.length, "jugador", "jugadores")} con movimientos, de mayor a menor saldo`}
      </p>
      {shown.length > 0 && (
        <ul role="list" className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
          {shown.map((p) => (
            <li key={p.id}>
              <Link
                href={`/panel-circuito/parque-coin/${p.id}`}
                className={`flex min-h-12 items-center justify-between gap-3 px-4 py-2 hover:bg-surface focus-visible:-outline-offset-3 ${FOCUS}`}
              >
                <span className="min-w-0 break-words font-semibold">{p.displayName}</span>
                <span className="shrink-0 tabular-nums">{coinsText(p.coins)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {found.length > shown.length && (
        <Button type="button" variant="outline" onClick={() => setAll(true)} className={`min-h-11 h-auto justify-self-start px-4 font-bold ${FOCUS}`}>
          Mostrar los {found.length}
        </Button>
      )}
    </div>
  )
}
