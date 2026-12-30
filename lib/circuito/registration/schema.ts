import { z } from "zod"
import type { RankedCategory } from "../fixedCategories"
import { categoryFullName } from "../tournamentLanding"

// Validación de la inscripción online (D45). Compartida entre el formulario y el
// servidor, que revalida todo: nunca se confía en lo que manda el cliente.
// Un envío lleva todas las categorías que se quiera, también dos de la misma
// modalidad. Toda categoría de dobles pide su compañero, en torneos mensuales y
// en americanos.

// Los mismos topes que la migración 029.
export const REGISTRATION_LIMITS = { name: 80, phone: 30 } as const

export interface RegistrationCategoryOption extends Pick<RankedCategory, "name" | "type"> {
  id: string
}

const CHOOSE_CATEGORY = "Elegí al menos una categoría."
const NAME_REQUIRED = "Escribí tu nombre y apellido."
const PHONE_REQUIRED = "Escribí un número de contacto."

const collapseSpaces = (text: string) => text.trim().replace(/\s+/g, " ")

const playerNameSchema = z
  .string(NAME_REQUIRED)
  .transform(collapseSpaces)
  .pipe(
    z
      .string()
      .min(1, NAME_REQUIRED)
      .max(REGISTRATION_LIMITS.name, `El nombre es demasiado largo (máximo ${REGISTRATION_LIMITS.name} caracteres).`),
  )

const contactPhoneSchema = z
  .string(PHONE_REQUIRED)
  .transform(collapseSpaces)
  .pipe(
    z
      .string()
      .refine((v) => v.replace(/\D/g, "").length >= 8, PHONE_REQUIRED)
      .regex(/^[0-9+()\-\s]*$/, "Usá solo números, espacios, + y guiones.")
      .max(REGISTRATION_LIMITS.phone, "El número de contacto es demasiado largo."),
  )

function entriesSchema(categories: readonly RegistrationCategoryOption[]) {
  const byId = new Map(categories.map((c) => [c.id, c]))
  return (
    z
      .array(
        z.object({
          categoryId: z.string(CHOOSE_CATEGORY),
          partnerName: z.string().transform(collapseSpaces).nullish(),
        }),
        CHOOSE_CATEGORY,
      )
      .min(1, CHOOSE_CATEGORY)
      // Va sobre la lista y no sobre el formulario entero: así los errores de las
      // parejas salen junto con los de los otros campos.
      .superRefine((entries, ctx) => {
        const seen = new Set<string>()
        entries.forEach(({ categoryId, partnerName }, index) => {
          const category = byId.get(categoryId)
          if (!category) {
            ctx.addIssue({ code: "custom", path: [index, "categoryId"], message: "Elegí una categoría de este torneo." })
            return
          }
          if (seen.has(categoryId)) {
            ctx.addIssue({ code: "custom", path: [index, "categoryId"], message: "Esta categoría está repetida." })
          }
          seen.add(categoryId)
          if (category.type !== "dobles") return
          if (!partnerName) {
            const message = `Escribí el nombre de tu pareja en ${categoryFullName(category)}.`
            ctx.addIssue({ code: "custom", path: [index, "partnerName"], message })
          } else if (partnerName.length > REGISTRATION_LIMITS.name) {
            const message = `El nombre de tu pareja es demasiado largo (máximo ${REGISTRATION_LIMITS.name} caracteres).`
            ctx.addIssue({ code: "custom", path: [index, "partnerName"], message })
          }
        })
      })
      // En single no hay compañero, aunque llegue uno.
      .transform((entries) =>
        entries.map(({ categoryId, partnerName }) => ({
          categoryId,
          partnerName: byId.get(categoryId)?.type === "dobles" ? (partnerName ?? null) : null,
        })),
      )
  )
}

/** `categories`: las de la edición. Una categoría que no esté ahí se rechaza. */
export function buildCircuitoRegistrationSchema(categories: readonly RegistrationCategoryOption[]) {
  return z.object({
    playerName: playerNameSchema,
    contactPhone: contactPhoneSchema,
    entries: entriesSchema(categories),
  })
}

export type CircuitoRegistrationInput = z.output<ReturnType<typeof buildCircuitoRegistrationSchema>>
