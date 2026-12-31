"use client"

import {
  createMasterEditionAction,
  finishFinalMasterAction,
  publishFinalMasterAction,
  reopenFinalMasterAction,
  unpublishFinalMasterAction,
  undoFinalMasterDrawAction,
} from "@/app/actions/final-master"
import { ActionButton } from "@/components/admin/action-button"
import { askBeforeLosingSchedule } from "@/components/admin/circuito/scheduleLoss"
import type { FinalMasterStatus } from "@/lib/final-master/finish"
import { MASTER_KINDS, type MasterKind } from "@/lib/final-master/kinds"

export function CreateMasterButton({ kind, year, label }: { kind: MasterKind; year: number; label?: string }) {
  return (
    <ActionButton
      label={label ?? `Crear ${MASTER_KINDS[kind].name} ${year}`}
      pendingLabel="Creando..."
      run={() => createMasterEditionAction(kind, year)}
    />
  )
}

// Botones del estado del torneo: borrador → Publicar; publicado → Finalizar
// (o Despublicar); finalizado → Reabrir.
export function FinalMasterStatusButtons({
  editionId,
  status,
  categoriesWithoutFinal,
  finalsUnknown = false,
}: {
  editionId: string
  status: FinalMasterStatus
  // Categorías con inscriptos y sin la final jugada (para la advertencia de Finalizar).
  categoriesWithoutFinal: string[]
  // No se pudieron leer las categorías: no se sabe cuáles tienen la final jugada.
  finalsUnknown?: boolean
}) {
  if (status === "upcoming") {
    return (
      <ActionButton
        label="Publicar torneo"
        pendingLabel="Publicando..."
        confirmText="El torneo pasa a verse en la web pública. ¿Publicar?"
        confirmLabel="Sí, publicar"
        run={() => publishFinalMasterAction(editionId)}
      />
    )
  }
  if (status === "finished") {
    return (
      <ActionButton
        label="Reabrir torneo"
        pendingLabel="Reabriendo..."
        variant="outline"
        confirmText="El torneo vuelve a figurar como en juego en la página de inicio y en el Circuito."
        confirmLabel="Sí, reabrir"
        run={() => reopenFinalMasterAction(editionId)}
      />
    )
  }
  return (
    <div className="flex flex-wrap items-start gap-3">
      <ActionButton
        label="Finalizar torneo"
        pendingLabel="Finalizando..."
        confirmLabel="Sí, finalizar"
        confirmContent={<FinishConfirmation categoriesWithoutFinal={categoriesWithoutFinal} finalsUnknown={finalsUnknown} />}
        run={() => finishFinalMasterAction(editionId)}
      />
      <ActionButton
        label="Despublicar"
        pendingLabel="Despublicando..."
        variant="outline"
        confirmText="El torneo deja de verse en la web pública. ¿Despublicar?"
        confirmLabel="Sí, despublicar"
        run={() => unpublishFinalMasterAction(editionId)}
      />
    </div>
  )
}

function FinishConfirmation({
  categoriesWithoutFinal,
  finalsUnknown,
}: {
  categoriesWithoutFinal: string[]
  finalsUnknown: boolean
}) {
  return (
    <div className="grid gap-2 text-sm text-foreground">
      {finalsUnknown && (
        <p role="status" className="rounded-md border-l-4 border-loss bg-loss-soft px-3 py-2.5 font-bold">
          No se pudo verificar qué categorías tienen la final jugada.
        </p>
      )}
      {categoriesWithoutFinal.length > 0 && (
        <div role="status" className="rounded-md border-l-4 border-loss bg-loss-soft px-3 py-2.5">
          <p className="font-bold">
            {categoriesWithoutFinal.length === 1
              ? "Una categoría todavía no tiene la final jugada:"
              : `${categoriesWithoutFinal.length} categorías todavía no tienen la final jugada:`}
          </p>
          <ul role="list" className="mt-1 list-disc pl-5">
            {categoriesWithoutFinal.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
          <p className="mt-1.5">Podés finalizar igual; esas categorías quedan como están.</p>
        </div>
      )}
      <p className="text-muted-foreground">
        Si lo finalizás, el torneo deja de figurar como en juego en la página de inicio y en el Circuito. Sus
        resultados siguen visibles y podés corregirlos. Si hace falta, lo podés reabrir.
      </p>
    </div>
  )
}

export function UndoDrawButton({ categoryId, disabled }: { categoryId: string; disabled?: boolean }) {
  return (
    <ActionButton
      label="Deshacer cuadros"
      pendingLabel="Deshaciendo..."
      variant="outline"
      disabled={disabled}
      confirmText="Se borran las zonas, el fixture y las semifinales. Los inscriptos se mantienen. ¿Deshacer los cuadros?"
      confirmLabel="Sí, deshacer"
      run={askBeforeLosingSchedule((confirmed) => undoFinalMasterDrawAction(categoryId, confirmed))}
    />
  )
}
