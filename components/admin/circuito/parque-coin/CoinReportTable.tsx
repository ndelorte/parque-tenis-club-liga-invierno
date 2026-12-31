import { cn } from "@/lib/utils"
import type { CoinFlow, CoinFlows, CoinReport } from "@/lib/parque-coin/balance"
import { coinMonth, coinNumber, coinsInPesos, coinsText } from "@/lib/parque-coin/statement"

const COLUMNS: { flow: CoinFlow; label: string }[] = [
  { flow: "issued", label: "Emitidas" },
  { flow: "redeemed", label: "Canjeadas" },
  { flow: "expired", label: "Vencidas" },
  { flow: "corrected", label: "Descontadas" },
]

/** Emitidas, canjeadas y vencidas por mes y en total (M7). En el celular cada mes es un bloque. */
export function CoinReportTable({ report: { months, total, available } }: { report: CoinReport }) {
  return (
    <div className="grid gap-4">
      <div className="rounded-lg border border-border bg-card p-4 sm:p-5">
        <p className="text-sm text-muted-foreground">Disponibles hoy</p>
        <p className="font-heading text-4xl font-extrabold leading-none">{coinsText(available)}</p>
        <p className="mt-1 text-muted-foreground">{coinsInPesos(available)}</p>
        <p className="mt-3 text-sm">
          {coinNumber(total.issued)} emitidas - {coinNumber(total.redeemed)} canjeadas - {coinNumber(total.expired)} vencidas -{" "}
          {coinNumber(total.corrected)} descontadas = {coinNumber(available)} disponibles
        </p>
      </div>
      <table className="w-full overflow-hidden rounded-lg border border-border bg-card text-left max-sm:block">
        <caption className="sr-only">Monedas por mes y en total</caption>
        <thead className="border-b border-border bg-surface text-sm max-sm:sr-only">
          <tr>
            <th scope="col" className="px-4 py-2 font-bold">
              Mes
            </th>
            {COLUMNS.map((c) => (
              <th key={c.flow} scope="col" className="px-4 py-2 text-right font-bold">
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border max-sm:block">
          {[...months].reverse().map((m) => (
            <Row key={m.month} title={coinMonth(m.month)} flows={m} />
          ))}
        </tbody>
        <tfoot className="border-t-2 border-border-strong font-bold max-sm:block">
          <Row title="Total" flows={total} />
        </tfoot>
      </table>
      <div className="grid max-w-[65ch] gap-1.5 text-sm text-muted-foreground">
        <p>Descontadas: lo que se corrigió después de acreditarlo y los ajustes que restan. Un canje anulado no cuenta como canjeado.</p>
        {total.absorbed > 0 && (
          <p>
            Además, el club absorbió <strong className="text-foreground">{coinsText(total.absorbed)}</strong>: ya {total.absorbed === 1 ? "estaba gastada" : "estaban gastadas"} cuando se corrigió el
            premio o se restó con un ajuste, y no se le {total.absorbed === 1 ? "descontó" : "descontaron"} a nadie.
          </p>
        )}
      </div>
    </div>
  )
}

function Row({ title, flows }: { title: string; flows: CoinFlows }) {
  return (
    <tr className="max-sm:grid max-sm:grid-cols-2 max-sm:gap-x-4 max-sm:px-4 max-sm:py-3">
      <th scope="row" className="py-2.5 font-bold max-sm:col-span-2 max-sm:pb-1 max-sm:pt-0 sm:px-4">
        {title}
      </th>
      {COLUMNS.map(({ flow, label }) => (
        <td key={flow} className={cn("tabular-nums max-sm:flex max-sm:justify-between max-sm:gap-2 sm:px-4 sm:py-2.5 sm:text-right", !flows[flow] && "text-muted-foreground")}>
          <span className="text-sm font-normal text-muted-foreground sm:hidden">{label}</span>
          {coinNumber(flows[flow])}
        </td>
      ))}
    </tr>
  )
}
