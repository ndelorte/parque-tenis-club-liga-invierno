import {
  setAmericanoRegistrationClosesOnAction,
  setAmericanoRegistrationOpenAction,
} from "@/app/actions/circuito-americanos"
import {
  confirmAmericanoEntriesAction,
  confirmRegistrationEntriesAction,
  rejectAmericanoEntryAction,
  rejectRegistrationEntryAction,
  reopenAmericanoEntryAction,
  setAmericanoEntryPaidAction,
  setRegistrationClosesOnAction,
  setRegistrationOpenAction,
  setRegistrationPaidAction,
  type ConfirmEntriesInput,
} from "@/app/actions/circuito-registrations"
import type { RegistrationTarget } from "@/lib/circuito/registration/types"

// De qué es la inscripción que se está resolviendo. Los torneos mensuales y los americanos
// usan las mismas pantallas; cambia a qué action le piden cada cosa.

export type RegistrationEvent = RegistrationTarget & { id: string }

export type RegistrationResult = { ok: true; notice?: string } | { ok: false; error: string }

interface RegistrationActions {
  setOpen: (open: boolean) => Promise<RegistrationResult>
  setClosesOn: (date: string | null) => Promise<RegistrationResult>
  confirm: (entries: ConfirmEntriesInput["entries"]) => ReturnType<typeof confirmRegistrationEntriesAction>
  reject: (entryId: string) => Promise<RegistrationResult>
  setPaid: (entryId: string, paid: boolean) => Promise<RegistrationResult>
  // Volver a pendiente una confirmada. null: en un torneo mensual no se puede.
  reopen: ((entryId: string) => Promise<RegistrationResult>) | null
}

export function registrationActions(event: RegistrationEvent): RegistrationActions {
  if (event.type === "americano") {
    const { id } = event
    return {
      setOpen: (open) => setAmericanoRegistrationOpenAction(id, open),
      setClosesOn: (date) => setAmericanoRegistrationClosesOnAction(id, date),
      confirm: (entries) =>
        confirmAmericanoEntriesAction({
          americanoId: id,
          entries: entries.map(({ entryId, playerId, player2Id }) => ({ entryId, playerId, player2Id })),
        }),
      reject: (entryId) => rejectAmericanoEntryAction(entryId, id),
      setPaid: (entryId, paid) => setAmericanoEntryPaidAction(entryId, id, paid),
      reopen: (entryId) => reopenAmericanoEntryAction(entryId),
    }
  }
  const { id, slug } = event
  return {
    setOpen: (open) => setRegistrationOpenAction(id, slug, open),
    setClosesOn: (date) => setRegistrationClosesOnAction(id, slug, date),
    confirm: (entries) => confirmRegistrationEntriesAction({ editionSlug: slug, entries }),
    reject: (entryId) => rejectRegistrationEntryAction(entryId, slug),
    setPaid: (entryId, paid) => setRegistrationPaidAction(entryId, slug, paid),
    reopen: null,
  }
}
