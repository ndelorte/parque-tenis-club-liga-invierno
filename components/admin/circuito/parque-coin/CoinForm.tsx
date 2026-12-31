"use client"

import { useEffect, useId, useRef, useState } from "react"
import { adjustCoinsAction, redeemCoinsAction } from "@/app/actions/parque-coin"
import { ActionButton } from "@/components/admin/action-button"
import { FOCUS } from "@/components/admin/focus"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { redemptionProblem } from "@/lib/parque-coin/balance"
import { coinsInPesos, coinsText, MAX_COIN_DETAIL, MAX_COINS_BY_HAND } from "@/lib/parque-coin/statement"

/** Canje o ajuste a mano. Con el mismo cuidado: un pedido se guarda una sola vez. */
export function CoinForm({ kind, playerId, available }: { kind: "redeem" | "adjust"; playerId: string; available: number }) {
  const id = useId()
  const isRedemption = kind === "redeem"
  // Identifica el pedido: un doble clic o un reintento son el mismo. Cambia recién al guardarse.
  const [requestId, setRequestId] = useState(() => crypto.randomUUID())
  const [amount, setAmount] = useState("")
  const [adds, setAdds] = useState(true)
  const [detail, setDetail] = useState("")
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null)
  const feedbackRef = useRef<HTMLParagraphElement>(null)

  // Después de guardar (o de un error) el foco va al mensaje, cuando ya está en la página.
  useEffect(() => {
    if (feedback) feedbackRef.current?.focus()
  }, [feedback])

  const coins = /^\d+$/.test(amount.trim()) ? Number(amount.trim()) : NaN
  const subtracts = isRedemption || !adds
  const problem = subtracts ? redemptionProblem(coins, available) : coins > 0 ? null : "La cantidad tiene que ser un número entero mayor a 0."
  const tooMany = coins > MAX_COINS_BY_HAND ? `La cantidad puede ser hasta ${coinsText(MAX_COINS_BY_HAND)}.` : null
  const shownProblem = amount.trim() ? (tooMany ?? problem) : null
  const ready = !problem && !tooMany && (isRedemption || detail.trim() !== "")

  async function save() {
    const input = { playerId, detail: detail.trim(), requestId }
    const result = isRedemption
      ? await redeemCoinsAction({ ...input, coins })
      : await adjustCoinsAction({ ...input, coins: adds ? coins : -coins })
    if (result.ok) {
      setFeedback({ ok: true, text: isRedemption ? `Canje guardado: ${coinsText(coins)}.` : `Ajuste guardado: ${adds ? (coins === 1 ? "se sumó" : "se sumaron") : coins === 1 ? "se restó" : "se restaron"} ${coinsText(coins)}.` })
      setRequestId(crypto.randomUUID())
      setAmount("")
      setDetail("")
    }
    return result
  }

  const change = (set: (value: string) => void) => (e: React.ChangeEvent<HTMLInputElement>) => {
    set(e.target.value)
    setFeedback(null)
  }

  return (
    <div className="grid gap-4 rounded-lg border border-border bg-card p-4 sm:p-5">
      {!isRedemption && (
        <fieldset>
          <legend className="text-sm font-medium">Qué hacer</legend>
          <div className="flex flex-wrap gap-x-5">
            {[true, false].map((value) => (
              <label key={String(value)} className="flex min-h-11 cursor-pointer items-center gap-2">
                <input
                  type="radio"
                  name={`${id}-signo`}
                  checked={adds === value}
                  onChange={() => {
                    setAdds(value)
                    setFeedback(null)
                  }}
                  className="size-4 accent-[var(--color-accent)]"
                />
                {value ? "Sumar monedas" : "Restar monedas"}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <div className="grid gap-4 sm:grid-cols-[160px_minmax(0,1fr)]">
        <div className="grid content-start gap-1.5">
          <Label htmlFor={`${id}-monedas`}>Monedas</Label>
          <Input
            id={`${id}-monedas`}
            inputMode="numeric"
            autoComplete="off"
            value={amount}
            onChange={change(setAmount)}
            aria-invalid={!!shownProblem}
            aria-describedby={`${id}-ayuda`}
            className="min-h-11 border-border-strong text-base"
          />
        </div>
        <div className="grid content-start gap-1.5">
          <Label htmlFor={`${id}-detalle`}>{isRedemption ? "Detalle" : "Motivo"}</Label>
          <Input
            id={`${id}-detalle`}
            value={detail}
            maxLength={MAX_COIN_DETAIL}
            onChange={change(setDetail)}
            required={!isRedemption}
            className="min-h-11 border-border-strong text-base"
          />
        </div>
        <p id={`${id}-ayuda`} role="status" className={`text-sm sm:col-span-2 ${shownProblem ? "font-semibold text-loss" : "text-muted-foreground"}`}>
          {isRedemption && available <= 0
            ? "No tiene monedas para canjear."
            : (shownProblem ??
              (coins > 0
                ? `${coinsText(coins)} = ${coinsInPesos(coins)}`
                : isRedemption
                  ? "1 moneda = $1.000. En el detalle, por qué se canjea."
                  : "El motivo es obligatorio y queda en el historial. Las monedas que se suman vencen a los 12 meses."))}
        </p>
      </div>
      <div className="flex">
        <ActionButton
          label={isRedemption ? "Canjear" : "Guardar el ajuste"}
          pendingLabel="Guardando..."
          disabled={!ready}
          confirmText={
            ready
              ? `Se ${isRedemption ? "descuenta" : adds ? "suma" : "resta"}${coins === 1 ? "" : "n"} ${coinsText(coins)} (${coinsInPesos(coins)}). El saldo queda en ${coinsText(available + (subtracts ? -coins : coins))}.`
              : "Completá los datos."
          }
          run={save}
          onResult={(result) => {
            // El mensaje de "guardado" ya lo dejó save().
            if (!result.ok) setFeedback({ ok: false, text: result.error })
          }}
        />
      </div>
      <p
        ref={feedbackRef}
        tabIndex={-1}
        role="status"
        className={`rounded text-sm font-semibold empty:hidden ${FOCUS} ${feedback?.ok === false ? "text-loss" : ""}`}
      >
        {feedback?.text}
      </p>
    </div>
  )
}
