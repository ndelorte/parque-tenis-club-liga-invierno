"use client"

import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { creditCoinsAction, startCoinsAction } from "@/app/actions/parque-coin"
import { ActionButton } from "@/components/admin/action-button"
import { FOCUS } from "@/components/admin/focus"
import { EmptyState, InlineError, Notice } from "@/components/admin/states"
import { plural } from "@/lib/circuito/tournamentLanding"
import type { CoinReport } from "@/lib/parque-coin/balance"
import { coinNumber, coinsInPesos, coinsText } from "@/lib/parque-coin/statement"
import { CoinPlayers, type CoinPlayerRow } from "./CoinPlayers"
import { CoinReportTable } from "./CoinReportTable"
import { CoinSection } from "./CoinSection"

export interface CoinHomeProps {
  /** Cuándo empezó y quién lo decidió; null si todavía no empezó. */
  start: { day: string; by: string } | null
  pending: { players: number; coins: number; movements: number; unread: string[] }
  /** Ediciones de Interparque con jugadores que no cobran por no tener ficha; null: no se pudo leer. */
  withoutProfile: { label: string; href: string; players: number }[] | null
  players: CoinPlayerRow[]
  report: CoinReport
}

type StartResult = { ok: true } | { ok: false; error: string }

/** La sección Parque Coin del panel. Recibe todo leído: no consulta la base. */
export function CoinHome({ start, pending, withoutProfile, players, report }: CoinHomeProps) {
  const notices = <WithoutProfile editions={withoutProfile} />
  // Al empezar, el botón desaparece: el resultado queda acá y el foco va al aviso de estado.
  const [startResult, setStartResult] = useState<StartResult | null>(null)
  const statusRef = useRef<HTMLDivElement>(null)
  const started = !!start // no el objeto: cambia en cada actualización y volvería a robar el foco
  useEffect(() => {
    if (startResult) statusRef.current?.focus()
  }, [startResult, started])
  const startError = startResult && !startResult.ok ? startResult.error : null
  if (!start) {
    return (
      <>
        {notices}
        <div ref={statusRef} tabIndex={-1} className={`mb-3 rounded-lg empty:hidden ${FOCUS}`}>
          {startError && <InlineError>{startError}</InlineError>}
        </div>
        <StartCoins {...pending} onResult={setStartResult} />
      </>
    )
  }
  return (
    <>
      <div className="mb-8 grid gap-3">
        <div ref={statusRef} tabIndex={-1} className={`grid scroll-mt-36 gap-3 rounded-lg ${FOCUS}`}>
          {startError && <InlineError>{startError}</InlineError>}
          <PendingCoins {...pending} onResult={setStartResult} />
        </div>
        {notices}
        <p className="text-sm text-muted-foreground">
          Se acredita solo desde el {start.day}. Lo empezó {start.by}.
        </p>
      </div>
      <CoinSection id="jugadores" title="Jugadores">
        <CoinPlayers players={players} />
      </CoinSection>
      <CoinSection id="reporte" title="Reporte">
        {report.months.length === 0 ? (
          <EmptyState title="Todavía no hay movimientos">Aparecen al terminar la primera categoría.</EmptyState>
        ) : (
          <CoinReportTable report={report} />
        )}
      </CoinSection>
    </>
  )
}

const couldNotRead = (unread: string[]) => `No se pudo leer: ${unread.join(", ")}.`

function StartCoins({ players, coins, unread, onResult }: CoinHomeProps["pending"] & { onResult: (result: StartResult) => void }) {
  return (
    <CoinSection id="empezar" title="Todavía no empezó">
      <div className="grid justify-items-start gap-4 rounded-lg border border-border bg-card p-4 sm:p-5">
        <p className="max-w-[65ch]">
          Al empezar se acredita todo lo jugado desde enero de 2027
          {coins > 0 ? (
            <>
              : hoy {coins === 1 ? "es" : "son"} <strong>{coinsText(coins)}</strong> ({coinsInPesos(coins)}) para <strong>{plural(players, "jugador", "jugadores")}</strong>.
            </>
          ) : (
            ". Hoy no hay ninguna moneda para acreditar."
          )}
        </p>
        <ul className="grid max-w-[65ch] list-disc gap-1.5 pl-5 text-muted-foreground">
          <li>Desde ese momento las monedas se acreditan solas con cada resultado que cargues.</li>
          <li>Los 12 meses de esas monedas corren desde el día en que empieces.</li>
          <li>No se puede deshacer.</li>
          <li>Los jugadores todavía no lo ven: Parque Coin no aparece en la web.</li>
        </ul>
        {unread.length > 0 ? (
          <Notice variant="error" title={couldNotRead(unread)}>
            Actualizá la página: para empezar hace falta leer todo.
          </Notice>
        ) : (
          <ActionButton
            label="Empezar a acreditar"
            pendingLabel="Acreditando..."
            confirmText={
              coins > 0
                ? `Se ${coins === 1 ? "acredita" : "acreditan"} ${coinsText(coins)} a ${plural(players, "jugador", "jugadores")} y los 12 meses corren desde hoy. No se puede deshacer.`
                : "Las monedas se acreditan solas desde hoy. No se puede deshacer."
            }
            run={startCoinsAction}
            onResult={onResult}
          />
        )}
      </div>
    </CoinSection>
  )
}

function PendingCoins({ movements, players, unread, onResult }: CoinHomeProps["pending"] & { onResult: (result: StartResult) => void }) {
  if (movements === 0 && unread.length === 0) {
    return <Notice variant="ok" title="Está todo acreditado" />
  }
  return (
    <Notice variant="error" title={movements > 0 ? "Hay cambios sin acreditar" : couldNotRead(unread)}>
      <p className="mb-3">
        {movements > 0
          ? `Falta actualizar las monedas de ${plural(players, "jugador", "jugadores")}: la última acreditación no se completó o se cambiaron datos por fuera del panel. Si recién cargaste un resultado, esperá unos segundos y actualizá la página.`
          : "Mientras tanto no se acredita ni se descuenta nada de eso."}
        {movements > 0 && unread.length > 0 && ` ${couldNotRead(unread)}`}
      </p>
      <div className="flex">
        <ActionButton label="Volver a acreditar" pendingLabel="Acreditando..." variant="outline" run={creditCoinsAction} onResult={onResult} />
      </div>
    </Notice>
  )
}

function WithoutProfile({ editions }: { editions: CoinHomeProps["withoutProfile"] }) {
  if (!editions || editions.length === 0) return null
  const total = editions.reduce((sum, e) => sum + e.players, 0)
  return (
    <Notice variant="error" title={`${plural(total, "jugador de Interparque no cobra", "jugadores de Interparque no cobran")}`} className="mb-3">
      <p>No tienen elegida su ficha del club.</p>
      <ul className="flex flex-wrap gap-x-4">
        {editions.map(({ label, href, players }) => (
          <li key={href}>
            <Link href={href} className="inline-flex min-h-11 items-center font-semibold text-accent-dark underline underline-offset-2">
              Elegir en la {label} ({coinNumber(players)})
            </Link>
          </li>
        ))}
      </ul>
    </Notice>
  )
}
