// Calendario 2027 del Circuito (reglas-circuito-del-parque.md, "Calendario
// 2027", D42), en orden de temporada. Es configuración: no crea ni renombra
// ediciones, que siguen saliendo de la base. Solo tiene el mes (la fecha real
// del Australia Open está sin definir, OQ-65).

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
