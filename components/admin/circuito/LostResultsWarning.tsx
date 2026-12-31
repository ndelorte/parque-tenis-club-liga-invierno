"use client"

import { AlertCircle } from "lucide-react"
import { Button } from "@/components/ui/button"

/** Antes de un cambio en la zona que borraría semifinales o final ya cargadas (S5). */
export function LostResultsWarning({
  results,
  busy,
  onConfirm,
  onCancel,
}: {
  results: readonly string[]
  busy: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <div role="alert" className="grid gap-3 rounded-lg border-l-4 border-loss bg-loss-soft p-4 text-foreground">
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 size-5 shrink-0 text-loss" aria-hidden />
        <div className="min-w-0 text-sm">
          <p className="font-bold">Con este cambio se borran resultados ya cargados</p>
          <p>No se cambió nada todavía. Si seguís, cambia quién pasa de la zona y se borra:</p>
          <ul className="mt-1 list-disc pl-5 [overflow-wrap:anywhere]">
            {results.map((result) => (
              <li key={result}>{result}</li>
            ))}
          </ul>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={busy} onClick={onConfirm} className="h-auto min-h-11 whitespace-normal px-5 font-bold">
          {busy ? "Guardando..." : "Guardar y borrar esos resultados"}
        </Button>
        <Button type="button" variant="outline" disabled={busy} onClick={onCancel} className="min-h-11 border-border-strong px-5 font-bold">
          Cancelar
        </Button>
      </div>
    </div>
  )
}
