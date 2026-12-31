import {
  setAmericanoRegistrationClosesOnAction,
  setAmericanoRegistrationOpenAction,
} from "@/app/actions/circuito-americanos"
import {
  confirmAmericanoEntriesAction,
  confirmRegistrationEntriesAction,
  rejectAmericanoEntryAction,
  rejectRegistrationEntryAction,
  setAmericanoEntryPaidAction,
  setRegistrationClosesOnAction,
  setRegistrationOpenAction,
  setRegistrationPaidAction,
  type ConfirmEntriesInput,
} from "@/app/actions/circuito-registrations"

// De qué es la inscripción que se está resolviendo. Los torneos mensuales y los americanos
// usan las mismas pantallas; cambia a qué action le piden cada cosa.

export type RegistrationEvent = { type: "monthly"; id: string; slug: string } | { type: "americano"; id: string }

type Result = { ok: true } | { ok: false; error: string }

interface RegistrationActions {
  setOpen: (open: boolean) => Promise<Result>
  setClosesOn: (date: string | null) => Promise<Result>
  confirm: (entries: ConfirmEntriesInput["entries"]) => ReturnType<typeof confirmRegistrationEntriesAction>
  reject: (entryId: string) => Promise<Result>
  setPaid: (entryId: string, paid: boolean) => Promise<Result>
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
    }
  }
  const { id, slug } = event
  return {
    setOpen: (open) => setRegistrationOpenAction(id, slug, open),
    setClosesOn: (date) => setRegistrationClosesOnAction(id, slug, date),
    confirm: (entries) => confirmRegistrationEntriesAction({ editionSlug: slug, entries }),
    reject: (entryId) => rejectRegistrationEntryAction(entryId, slug),
    setPaid: (entryId, paid) => setRegistrationPaidAction(entryId, slug, paid),
  }
}
