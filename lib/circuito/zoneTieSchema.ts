import { z } from "zod"

/** Lo que manda el panel al resolver un empate de zona, en un torneo mensual o un Master. */
export const tieChoiceSchema = z.object({
  categoryId: z.string().uuid(),
  tiedIds: z.array(z.string().uuid()).min(3).max(8),
  pickedIds: z.array(z.string().uuid()).min(1).max(2),
})
