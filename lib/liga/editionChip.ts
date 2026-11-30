import type { Tournament } from "@/lib/tournament/types"
import type { EditionStage } from "@/lib/liga/editionStage"
import { areTeamsPublic } from "@/lib/liga/editionStage"

// Cartel de estado y texto del link de una edición de la Liga, para el selector
// y el encabezado de la edición. Sale de la etapa real, no solo de `status`:
// una edición activa puede estar en inscripción, armando los cuadros o en juego.

export type EditionChipTone = "active" | "upcoming" | "finished"

export interface EditionChip {
  label: string
  tone: EditionChipTone
  // Texto del link de la tarjeta del selector.
  cta: string
}

type ChipTournament = Pick<Tournament, "status" | "registration_open">

// `stage` es la etapa calculada con `getEditionStage`. Si no se conoce (no se
// leyeron las series), una edición activa sin inscripción abierta figura
// "En juego", como antes.
export function editionChip(tournament: ChipTournament, registrationOpen: boolean, stage?: EditionStage): EditionChip {
  if (tournament.status === "finished") return { label: "Finalizada", tone: "finished", cta: "Ver podio" }
  if (registrationOpen) return { label: "Inscripción abierta", tone: "upcoming", cta: "Inscribí tu equipo" }
  if (tournament.status === "upcoming") return { label: "Próxima", tone: "upcoming", cta: "Ver edición" }
  if (stage === "drawing") {
    return {
      label: "Armando los cuadros",
      tone: "upcoming",
      cta: areTeamsPublic(tournament) ? "Ver equipos inscriptos" : "Ver edición",
    }
  }
  return { label: "En juego", tone: "active", cta: "Ver tabla y fixture" }
}
