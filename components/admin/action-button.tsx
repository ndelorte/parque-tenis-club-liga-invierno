"use client"

import { useId, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { InlineError } from "@/components/admin/states"
import { Button } from "@/components/ui/button"

type Result = { ok: true } | { ok: false; error: string }

const FOCUS = "focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-accent"

// Botón que corre una action, muestra el error y refresca la página. Si tiene
// confirmación (confirmText / confirmContent), se pide dentro de la página, sin
// diálogos del navegador.
export function ActionButton({
  label,
  pendingLabel,
  run,
  confirmText,
  confirmContent,
  confirmLabel,
  variant = "default",
  disabled = false,
}: {
  label: string
  pendingLabel: string
  run: () => Promise<Result>
  confirmText?: string
  confirmContent?: React.ReactNode
  confirmLabel?: string
  variant?: "default" | "outline"
  disabled?: boolean
}) {
  const router = useRouter()
  const titleId = useId()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const [loading, setLoading] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState("")
  const needsConfirm = !!(confirmText || confirmContent)

  async function execute() {
    setLoading(true)
    setError("")
    const result = await run().catch(() => ({ ok: false as const, error: "No se pudo guardar el cambio. Probá de nuevo." }))
    setLoading(false)
    backToTrigger()
    if (result.ok) router.refresh()
    else setError(result.error)
  }

  function handle() {
    setError("")
    if (needsConfirm) setConfirming(true)
    else void execute()
  }

  // Devuelve el foco al botón que abrió la confirmación.
  function backToTrigger() {
    setConfirming(false)
    requestAnimationFrame(() => triggerRef.current?.focus())
  }

  if (confirming) {
    return (
      <div
        role="group"
        aria-labelledby={titleId}
        className="grid max-w-xl gap-3 rounded-lg border-2 border-border-strong bg-surface p-4"
      >
        <p id={titleId} className="font-bold text-foreground">
          {label}?
        </p>
        {confirmText && <p className="text-sm text-muted-foreground">{confirmText}</p>}
        {confirmContent}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant={variant}
            onClick={execute}
            disabled={loading}
            className={`press min-h-11 h-auto px-4 text-[15px] font-bold ${FOCUS}`}
          >
            {loading ? pendingLabel : (confirmLabel ?? `Sí, ${label.toLowerCase()}`)}
          </Button>
          <Button
            type="button"
            variant="outline"
            autoFocus
            onClick={backToTrigger}
            disabled={loading}
            className={`press min-h-11 h-auto px-4 text-[15px] font-bold ${FOCUS}`}
          >
            Cancelar
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="grid gap-2">
      <Button
        ref={triggerRef}
        type="button"
        variant={variant}
        onClick={handle}
        disabled={loading || disabled}
        className={`press min-h-11 h-auto px-4 text-[15px] font-bold ${FOCUS}`}
      >
        {loading ? pendingLabel : label}
      </Button>
      {error && <InlineError>{error}</InlineError>}
    </div>
  )
}
