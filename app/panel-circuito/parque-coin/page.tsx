import type { Metadata } from "next"
import { AdminPageHeader, AdminShell } from "@/components/admin/admin-shell"
import { CoinHome, type CoinHomeProps } from "@/components/admin/circuito/parque-coin/CoinHome"
import { Notice } from "@/components/admin/states"
import { getArgentinaDateKey } from "@/lib/dates/argentina"
import { getCoinStart } from "@/lib/data/parque-coin"
import { getPendingCoins } from "@/lib/data/parque-coin/credit"
import { getCoinPlayers, getInterparqueNumbers } from "@/lib/data/parque-coin/names"
import { editionLabel } from "@/lib/interparque/editions"
import { coinBalance, coinReport } from "@/lib/parque-coin/balance"
import { coinDay } from "@/lib/parque-coin/statement"

export const metadata: Metadata = { title: "Parque Coin | Panel Circuito del Parque" }
export const dynamic = "force-dynamic"

// Solo lee: qué falta acreditar se calcula acá y lo escribe la acción.
async function load(): Promise<{ problem: string } | { home: CoinHomeProps }> {
  const start = await getCoinStart()
  if (start.migration !== null) return { problem: start.migration }
  const [{ ledger, pending, unread, withoutProfile }, players, numbers] = await Promise.all([
    getPendingCoins(),
    getCoinPlayers(),
    getInterparqueNumbers(),
  ])
  const today = getArgentinaDateKey()
  const movements = Map.groupBy(ledger, (m) => m.playerId)
  return {
    home: {
      start: start.startedAt ? { day: coinDay(getArgentinaDateKey(new Date(start.startedAt))), by: start.startedBy! } : null,
      pending: {
        movements: pending.length,
        players: new Set(pending.map((m) => m.playerId)).size,
        coins: pending.reduce((sum, m) => sum + m.amount, 0),
        unread,
      },
      withoutProfile:
        withoutProfile?.map(({ editionId, players }) => {
          const number = numbers.get(editionId) ?? 0
          return { label: editionLabel(number), href: `/panel-interparque/${number}#fichas`, players }
        }) ?? null,
      players: players
        .filter((p) => p.active || movements.has(p.id))
        .map((p) => ({
          id: p.id,
          displayName: p.displayName,
          coins: coinBalance(movements.get(p.id) ?? [], today).available,
          hasMovements: movements.has(p.id),
        }))
        .sort((a, b) => b.coins - a.coins || a.displayName.localeCompare(b.displayName, "es")),
      report: coinReport(ledger, today),
    },
  }
}

export default async function ParqueCoinPage() {
  const loaded = await load().catch(() => null)
  return (
    <AdminShell panel="circuito" context="Parque Coin" currentSection="parque-coin">
      <AdminPageHeader title="Parque Coin" lede="Las monedas que ganan los jugadores al competir. 1 moneda = $1.000. Solo se ve en el panel." />
      {!loaded ? (
        <Notice variant="error" title="No se pudieron leer los datos de Parque Coin">
          Actualizá la página en un momento.
        </Notice>
      ) : "problem" in loaded ? (
        <Notice variant="error" title={loaded.problem}>
          El resto del panel sigue andando igual.
        </Notice>
      ) : (
        <CoinHome {...loaded.home} />
      )}
    </AdminShell>
  )
}
