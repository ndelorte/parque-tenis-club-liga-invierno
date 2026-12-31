import { EmptyState } from "@/components/admin/states"
import type { CoinBalance } from "@/lib/parque-coin/balance"
import { coinDay, coinsInPesos, coinsText, signedCoins, type StatementRow } from "@/lib/parque-coin/statement"
import { cn } from "@/lib/utils"
import { AnnulRedemption } from "./AnnulRedemption"
import { CoinForm } from "./CoinForm"
import { CoinSection } from "./CoinSection"

export interface CoinPlayerProps {
  playerId: string
  balance: CoinBalance
  rows: StatementRow[]
}

/** La ficha de Parque Coin de un jugador. Recibe todo leído: no consulta la base. */
export function CoinPlayer({ playerId, balance: { available, lots }, rows }: CoinPlayerProps) {
  const expiring = [...Map.groupBy(lots, (lot) => lot.expiresOn)]
  return (
    <>
      <CoinSection id="saldo" title="Saldo">
        <div className="grid gap-4 rounded-lg border border-border bg-card p-4 sm:grid-cols-2 sm:p-5">
          <div>
            <p className="font-heading text-4xl font-extrabold leading-none">{coinsText(available)}</p>
            <p className="mt-1 text-muted-foreground">{coinsInPesos(available)}</p>
          </div>
          {expiring.length > 0 && (
            <div>
              <h3 className="font-bold">Vencimientos</h3>
              <ul role="list" className="mt-1 grid gap-1">
                {expiring.map(([day, own]) => (
                  <li key={day} className="flex flex-wrap justify-between gap-x-3">
                    <span className="text-muted-foreground">{coinDay(day)}</span>
                    <span className="tabular-nums">{coinsText(own.reduce((sum, lot) => sum + lot.remaining, 0))}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </CoinSection>

      <CoinSection id="canjear" title="Canjear">
        {/* Siempre montado: con saldo 0 tiene que quedar el "Canje guardado". */}
        <CoinForm kind="redeem" playerId={playerId} available={available} />
      </CoinSection>

      <CoinSection id="ajuste" title="Ajuste a mano">
        <CoinForm kind="adjust" playerId={playerId} available={available} />
      </CoinSection>

      <CoinSection id="movimientos" title="Movimientos">
        {rows.length === 0 ? (
          <EmptyState title="Todavía no tiene movimientos">Aparecen cuando gana monedas o cuando cargás un ajuste.</EmptyState>
        ) : (
          <ul role="list" className="divide-y divide-border rounded-lg border border-border bg-card">
            {rows.map((row) => (
              <li key={row.id} className="grid gap-2 px-4 py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-bold">
                      {row.title}
                      {row.redemption === "annulled" && <span className="font-normal text-muted-foreground"> (anulado)</span>}
                    </p>
                    {row.origin && <p className="break-words">{row.origin}</p>}
                    <p className="break-words text-sm text-muted-foreground">
                      {row.date}
                      {row.by && `, por ${row.by}`}
                    </p>
                  </div>
                  <p className={cn("shrink-0 text-lg font-bold tabular-nums", row.coins > 0 ? "text-win" : "text-foreground")}>{signedCoins(row.coins)}</p>
                </div>
                {row.redemption && (
                  <AnnulRedemption playerId={playerId} movementId={row.id} coins={-row.coins} date={row.date} annulled={row.redemption === "annulled"} />
                )}
              </li>
            ))}
          </ul>
        )}
      </CoinSection>
    </>
  )
}
