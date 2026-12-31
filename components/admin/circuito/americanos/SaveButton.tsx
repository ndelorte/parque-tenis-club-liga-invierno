import { Loader2 } from "lucide-react"
import { FOCUS } from "@/components/admin/focus"
import { InlineError } from "@/components/admin/states"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import type { useSave } from "./useSave"

/** Botón de guardar con su aviso. `aria-disabled` y no `disabled`: al guardar no se pierde el foco. */
export function SaveButton({
  state: { busy, error, saved },
  unsaved,
  blocked = false,
  id,
  children,
  extra,
}: {
  state: ReturnType<typeof useSave>
  unsaved: boolean
  blocked?: boolean // hay cambios, pero así no se pueden guardar
  id?: string // del botón, para devolverle el foco
  children: React.ReactNode
  extra?: React.ReactNode
}) {
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button
          id={id}
          type="submit"
          aria-disabled={busy || !unsaved || blocked}
          className={cn("h-auto min-h-11 whitespace-normal px-5 font-bold aria-disabled:cursor-not-allowed aria-disabled:opacity-50", FOCUS)}
        >
          {busy && <Loader2 className="animate-spin" size={16} aria-hidden />}
          {children}
        </Button>
        {extra}
        <p role="status" className="text-sm font-semibold empty:hidden">
          {unsaved ? "Cambios sin guardar" : saved ? "Guardado" : ""}
        </p>
      </div>
      {error && <InlineError>{error}</InlineError>}
    </div>
  )
}
