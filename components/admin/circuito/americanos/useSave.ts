import { useState } from "react"

type Result = { ok: true } | { ok: false; error: string }

/** Guardar desde un formulario del panel: en curso, el error y si ya quedó guardado. */
export function useSave() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [saved, setSaved] = useState(false)

  async function save(action: () => Promise<Result>) {
    if (busy) return
    setBusy(true)
    setError("")
    setSaved(false)
    const result = await action().catch(() => ({ ok: false as const, error: "No se pudo guardar el cambio. Probá de nuevo." }))
    setBusy(false)
    if (result.ok) setSaved(true)
    else setError(result.error)
  }
  /** Al volver a tocar el formulario, el aviso anterior ya no corresponde. */
  function changed() {
    setError("")
    setSaved(false)
  }
  return { busy, error, saved, save, changed }
}
