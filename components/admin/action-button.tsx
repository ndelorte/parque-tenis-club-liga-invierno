"use client"

import { useId, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { FOCUS } from "@/components/admin/focus"
import { InlineError } from "@/components/admin/states"
import { Button } from "@/components/ui/button"

type Result = { ok: true; notice?: string } | { ok: false; error: string }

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
  about,
  onResult,
}: {
  label: string
  pendingLabel: string
  run: () => Promise<Result>
  confirmText?: string
  confirmContent?: React.ReactNode
  confirmLabel?: string
  variant?: "default" | "outline"
  disabled?: boolean
  about?: string // de qué se trata, para el lector de pantalla, si el botón se repite en una lista
  // Para un botón que desaparece con el cambio: el resultado y el foco van a otra parte de la página.
  onResult?: (result: Result) => void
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
    if (onResult) {
      setConfirming(false)
      onResult(result)
    } else {
      backToTrigger()
      if (!result.ok) setError(result.error)
    }
    if (result.ok) router.refresh()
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
            disabled={loading || disabled}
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
        {about && <span className="sr-only"> {about}</span>}
      </Button>
      {error && <InlineError>{error}</InlineError>}
    </div>
  )
}
