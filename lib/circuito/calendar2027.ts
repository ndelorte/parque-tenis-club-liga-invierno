// Calendario 2027 del Circuito (reglas-circuito-del-parque.md, "Calendario
// 2027", D42), en orden de temporada. Es configuración: no crea ni renombra
// ediciones, que siguen saliendo de la base. Solo tiene el mes (la fecha real
// del Australia Open está sin definir, OQ-65).

import type { AmericanoKind } from "./americanos"
import { isGrandSlamMonth } from "./pointsTable"

export interface SeasonTournament {
  month: number
  name: string
  // Mid Master y Final Master son torneos especiales: no suman puntos ni
  // cuentan entre los 12 torneos del año.
  kind: "monthly" | "mid_master" | "final_master"
  isGrandSlam: boolean // puntos dobles (pointsTable.ts)
}

const monthly = (month: number, name: string): SeasonTournament => ({
  month,
  name,
  kind: "monthly",
  isGrandSlam: isGrandSlamMonth(month),
})

export const CIRCUITO_CALENDAR_2027: readonly SeasonTournament[] = [
  monthly(1, "Australia Open"),
  monthly(2, "Argentina Open"),
  monthly(3, "Miami Open"),
  monthly(4, "Monte Carlo"),
  monthly(5, "Roland Garros"),
  monthly(6, "Halle Open"),
  { month: 7, name: "Mid Master", kind: "mid_master", isGrandSlam: false },
  monthly(7, "Wimbledon"),
  monthly(8, "Cincinnati Open"),
  monthly(9, "US Open"),
  monthly(10, "China Open"),
  monthly(11, "Paris Open"),
  monthly(12, "Belgrado Open"),
  { month: 12, name: "Final Master", kind: "final_master", isGrandSlam: false },
]

export interface SeasonAmericano {
  date: string // "AAAA-MM-DD"
  kind: AmericanoKind
}

// Americanos de 2027 (D49). También es configuración: los crea el panel. Las categorías de
// cada uno las define el organizador cerca de la fecha. El Aniversario no suma puntos.
export const AMERICANOS_CALENDAR_2027: readonly SeasonAmericano[] = [
  { date: "2027-03-24", kind: "doble" },
  { date: "2027-03-26", kind: "single" },
  { date: "2027-04-02", kind: "mixto" },
  { date: "2027-05-25", kind: "doble" },
  { date: "2027-06-20", kind: "single" },
  { date: "2027-07-09", kind: "mixto" },
  { date: "2027-08-16", kind: "doble" },
  { date: "2027-10-03", kind: "aniversario" },
  { date: "2027-10-11", kind: "single" },
  { date: "2027-11-20", kind: "mixto" },
]
