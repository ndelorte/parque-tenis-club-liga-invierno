import { z } from "zod"
import { CIRCUITO_FORMAT_SPEC } from "./formatSpec"

/** Lo que manda el panel al elegir preclasificados. Solo pesa entre quienes comparten puesto. */
export const seedChoicesSchema = z
  .array(
    z.object({
      picked: z.array(z.string().uuid()).max(CIRCUITO_FORMAT_SPEC.seededCount),
      among: z.array(z.string().uuid()).max(500),
    }),
  )
  .max(CIRCUITO_FORMAT_SPEC.seededCount)
