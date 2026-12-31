"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Loader2 } from "lucide-react"
import { createAmericanoAction } from "@/app/actions/circuito-americanos"
import { FOCUS } from "@/components/admin/focus"
import { InlineError } from "@/components/admin/states"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { AMERICANO_KIND_NAMES } from "@/lib/circuito/americanoSeason"
import { AMERICANO_KINDS, type AmericanoKind } from "@/lib/circuito/americanos"
import { cn } from "@/lib/utils"

const FAILED = "No se pudo guardar el cambio. Probá de nuevo."

// Al crearlo se pasa a su página: ahí se le eligen las categorías.
function useCreate() {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")

  async function create(date: string, kind: AmericanoKind) {
    if (busy) return
    setBusy(true)
    setError("")
    const result = await createAmericanoAction({ date, kind }).catch(() => ({ ok: false as const, error: FAILED }))
    if (result.ok) {
      router.push(`/panel-circuito/americanos/${result.id}`)
      return
    }
    setBusy(false)
    setError(result.error)
  }
  return { create, busy, error }
}

/** Crea uno del calendario. `description`: de cuál se trata, para el lector de pantalla. */
export function CreateAmericanoButton({ date, kind, description }: { date: string; kind: AmericanoKind; description: string }) {
  const { create, busy, error } = useCreate()
  return (
    <div className="grid max-w-[45%] shrink-0 justify-items-end gap-1.5">
      <Button
        type="button"
        variant="outline"
        aria-disabled={busy}
        onClick={() => void create(date, kind)}
        className={cn("min-h-11 border-border-strong px-5 font-bold aria-disabled:opacity-50", FOCUS)}
      >
        {busy && <Loader2 className="animate-spin" size={16} aria-hidden />}
        {busy ? "Creando..." : "Crear"}
        <span className="sr-only"> {description}</span>
      </Button>
      {error && <InlineError>{error}</InlineError>}
    </div>
  )
}

/** Uno fuera del calendario: fecha y modalidad a mano. */
export function CreateAmericanoForm() {
  const { create, busy, error } = useCreate()
  const [date, setDate] = useState("")
  const [kind, setKind] = useState<AmericanoKind>("single")
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        if (date) void create(date, kind)
      }}
      className="grid gap-3 rounded-lg border border-border bg-card p-4 sm:p-5"
    >
      <h2 className="font-heading text-xl font-extrabold uppercase">Crear uno en otra fecha</h2>
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor="americano-date">Fecha</Label>
          <Input
            id="americano-date"
            type="date"
            min="2027-01-01"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="min-h-11 border-border-strong text-base"
          />
        </div>
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor="americano-kind">Modalidad</Label>
          <select
            id="americano-kind"
            value={kind}
            onChange={(e) => setKind(e.target.value as AmericanoKind)}
            className="h-11 w-full min-w-0 rounded-md border border-border-strong bg-card px-2.5 text-base text-foreground focus-visible:outline-3 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {AMERICANO_KINDS.map((k) => (
              <option key={k} value={k}>
                {AMERICANO_KIND_NAMES[k]}
              </option>
            ))}
          </select>
        </div>
        <Button
          type="submit"
          aria-disabled={busy || !date}
          className={cn("min-h-11 justify-self-start px-5 font-bold aria-disabled:cursor-not-allowed aria-disabled:opacity-50", FOCUS)}
        >
          {busy && <Loader2 className="animate-spin" size={16} aria-hidden />}
          {busy ? "Creando..." : "Crear americano"}
        </Button>
      </div>
      {error && <InlineError>{error}</InlineError>}
    </form>
  )
}
