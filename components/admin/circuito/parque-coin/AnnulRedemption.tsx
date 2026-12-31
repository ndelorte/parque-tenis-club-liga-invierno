"use client"

import { useRouter } from "next/navigation"
import { useId, useState } from "react"
import { annulRedemptionAction } from "@/app/actions/parque-coin"
import { FOCUS } from "@/components/admin/focus"
import { InlineError } from "@/components/admin/states"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { coinsText, MAX_COIN_DETAIL } from "@/lib/parque-coin/statement"

const BUTTON = `press h-auto min-h-11 px-4 text-[15px] font-bold ${FOCUS}`

/** Anular un canje, con su motivo. Las monedas vuelven con el vencimiento que tenían. */
export function AnnulRedemption({ playerId, movementId, coins, date }: { playerId: string; movementId: number; coins: number; date: string }) {
  const id = useId()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  async function annul() {
    if (busy) return
    if (!reason.trim()) return setError("Escribí el motivo.")
    setBusy(true)
    setError("")
    const result = await annulRedemptionAction({ playerId, movementId, detail: reason.trim() }).catch(() => ({
      ok: false as const,
      error: "No se pudo guardar el cambio. Probá de nuevo.",
    }))
    setBusy(false)
    if (result.ok) router.refresh() // el movimiento pasa a figurar anulado, sin este botón
    else setError(result.error)
  }

  if (!open) {
    return (
      <Button type="button" variant="outline" onClick={() => setOpen(true)} className={`justify-self-start ${BUTTON}`}>
        Anular canje<span className="sr-only"> de {coinsText(coins)} del {date}</span>
      </Button>
    )
  }
  return (
    <form
      aria-labelledby={`${id}-titulo`}
      className="grid max-w-xl gap-3 rounded-lg border-2 border-border-strong bg-surface p-4"
      onSubmit={(e) => {
        e.preventDefault()
        void annul()
      }}
    >
      <p id={`${id}-titulo`} className="font-bold">
        ¿Anular este canje?
      </p>
      <p className="text-sm text-muted-foreground">{coins === 1 ? "Vuelve" : "Vuelven"} {coinsText(coins)}, con el vencimiento que {coins === 1 ? "tenía" : "tenían"}.</p>
      <div className="grid gap-1.5">
        <Label htmlFor={`${id}-motivo`}>Motivo</Label>
        <Input
          id={`${id}-motivo`}
          autoFocus
          value={reason}
          maxLength={MAX_COIN_DETAIL}
          onChange={(e) => {
            setReason(e.target.value)
            setError("")
          }}
          className="min-h-11 border-border-strong bg-card text-base"
        />
      </div>
      {error && <InlineError>{error}</InlineError>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" aria-disabled={busy} className={`aria-disabled:opacity-50 ${BUTTON}`}>
          {busy ? "Anulando..." : "Sí, anular canje"}
        </Button>
        <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={busy} className={BUTTON}>
          Cancelar
        </Button>
      </div>
    </form>
  )
}
