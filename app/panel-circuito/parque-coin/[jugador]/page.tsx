import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import { AdminPageHeader, AdminShell } from "@/components/admin/admin-shell"
import { CoinPlayer } from "@/components/admin/circuito/parque-coin/CoinPlayer"
import { getArgentinaDateKey } from "@/lib/dates/argentina"
import { getCoinLedger, getCoinRules, getCoinStart } from "@/lib/data/parque-coin"
import { getCoinOrigins, getCoinPlayer } from "@/lib/data/parque-coin/names"
import { coinBalance } from "@/lib/parque-coin/balance"
import { coinStatement } from "@/lib/parque-coin/statement"

export const metadata: Metadata = { title: "Jugador | Parque Coin | Panel Circuito del Parque" }
export const dynamic = "force-dynamic"

const HOME = "/panel-circuito/parque-coin"

export default async function ParqueCoinPlayerPage({ params }: { params: Promise<{ jugador: string }> }) {
  const found = await getCoinPlayer((await params).jugador)
  if (!found) notFound()
  if (found.mergedInto) redirect(`${HOME}/${found.mergedInto}`)
  // Sin una migración o sin empezar no hay nada que ver ni que cargar: lo explica la portada.
  const start = await getCoinStart()
  if (start.migration !== null || !start.startedAt) redirect(HOME)

  const { id, displayName } = found.player
  const [ledger, rules] = await Promise.all([getCoinLedger(id), getCoinRules()])
  return (
    <AdminShell panel="circuito" context="Parque Coin" currentSection="parque-coin">
      <AdminPageHeader title={displayName} crumbs={[{ label: "Parque Coin", href: HOME }, { label: displayName }]} />
      <CoinPlayer
        playerId={id}
        balance={coinBalance(ledger, getArgentinaDateKey())}
        rows={coinStatement(ledger, rules, await getCoinOrigins(ledger))}
      />
    </AdminShell>
  )
}
