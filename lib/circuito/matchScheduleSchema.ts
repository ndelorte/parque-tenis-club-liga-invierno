// Día, hora y sede que manda el panel. Va aparte de matchSchedule.ts para no sumar Zod
// a lo que carga el navegador.

import { z } from "zod"
import { isDateOnly } from "@/lib/dates/dateOnly"
import { TIME_WITHOUT_DAY } from "./matchSchedule"

// Al escribir el año a medias, el campo manda "0027": es una fecha real, pero de otra época.
const isMatchDay = (value: string) => isDateOnly(value) && value >= "2020" && value < "2100"

export const matchScheduleSchema = z
  .object({
    matchId: z.guid(),
    date: z.string().refine(isMatchDay, "El día no es válido: revisá también el año.").nullable(),
    time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "La hora no es válida.").nullable(),
    // Que esté en la lista de sedes se controla al guardar (saveMatchSchedules).
    venueId: z.string().min(1).max(100),
  })
  .refine(({ date, time }) => !time || !!date, TIME_WITHOUT_DAY)

export const matchSchedulesSchema = z.array(matchScheduleSchema).min(1).max(500)

export type MatchScheduleInput = z.infer<typeof matchScheduleSchema>
