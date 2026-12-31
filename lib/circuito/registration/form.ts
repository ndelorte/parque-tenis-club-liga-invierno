// Lógica del formulario público de inscripción: cómo se agrupan las categorías,
// qué se manda y qué error va en cada campo. La validación es la de schema.ts, la
// misma que usa el servidor.

import { orderRankedCategories, type RankedCategory } from "../fixedCategories"
import { categoryFullName } from "../tournamentLanding"
import { buildCircuitoRegistrationSchema, type RegistrationCategoryOption } from "./schema"
import type { RegistrationTarget } from "./types"

export interface CategoryOption {
  id: string
  label: string // "Primera"
  fullName: string // "Single Caballeros Primera"
  isDoubles: boolean
}

export interface CategoryGroup {
  title: string // "Single Caballeros"
  options: CategoryOption[]
}

const LEVEL = /^(.+) (Primera|Intermedia|Segunda|Tercera)$/i

/**
 * Categorías agrupadas por modalidad, en el orden fijo de la temporada. Las que no
 * terminan en un nivel (agregadas a mano, o "Caballeros +50" de 2026) van con su
 * nombre bajo "Single" o "Doble".
 */
export function groupCategories(
  categories: readonly (RankedCategory & { id: string })[],
  year: number,
): CategoryGroup[] {
  const groups = new Map<string, CategoryOption[]>()
  for (const category of orderRankedCategories(categories, year)) {
    const fullName = categoryFullName(category)
    const [, title, label] = LEVEL.exec(fullName) ?? /^(\S+) (.+)$/.exec(fullName) ?? ["", fullName, fullName]
    const options = groups.get(title) ?? []
    options.push({ id: category.id, label, fullName, isDoubles: category.type === "dobles" })
    groups.set(title, options)
  }
  return [...groups].map(([title, options]) => ({ title, options }))
}

/** Títulos y ayudas de las categorías, según a qué se inscribe. */
export function categoryTexts(
  { type }: Pick<RegistrationTarget, "type">,
  categories: readonly Pick<RankedCategory, "type">[],
): { legend: string; intro: string | null; pairs: string | null } {
  const intro = categories.length > 1 ? "Podés anotarte en todas las que quieras." : null
  if (type === "monthly") return { legend: "Categorías", intro, pairs: "En dobles alcanza con que se anote uno de los dos." }
  if (categories.every((c) => c.type === "dobles")) {
    return {
      legend: "Categoría y pareja",
      intro,
      pairs: "El americano se juega siempre en pareja: alcanza con que se anote uno de los dos.",
    }
  }
  return { legend: categories.length > 1 ? "Categorías" : "Categoría", intro, pairs: null }
}

export interface RegistrationFormValues {
  playerName: string
  contactPhone: string
  selected: readonly string[] // ids de las categorías marcadas
  partners: Readonly<Record<string, string>> // compañero por id de categoría
}

/** Lo que se manda: las categorías marcadas, en el orden en que se ven. */
export function toRegistrationInput(values: RegistrationFormValues, groups: readonly CategoryGroup[]) {
  return {
    playerName: values.playerName,
    contactPhone: values.contactPhone,
    entries: selectedOptions(values, groups).map(({ id, isDoubles }) => ({
      categoryId: id,
      // Si se desmarcó y se volvió a marcar, el compañero escrito sigue estando.
      partnerName: isDoubles ? (values.partners[id] ?? "") : null,
    })),
  }
}

export function selectedOptions(values: Pick<RegistrationFormValues, "selected">, groups: readonly CategoryGroup[]) {
  return groups.flatMap((g) => g.options).filter(({ id }) => values.selected.includes(id))
}

/** Errores de Zod por campo ("playerName", "entries.1.partnerName"): el primero de cada uno. */
export function issuesByField(issues: readonly { path: PropertyKey[]; message: string }[]): Record<string, string> {
  const errors: Record<string, string> = {}
  for (const { path, message } of issues) errors[path.join(".")] ??= message
  return errors
}

/** Los mismos errores que daría el servidor; vacío si se puede enviar. */
export function validateRegistration(
  input: ReturnType<typeof toRegistrationInput>,
  categories: readonly RegistrationCategoryOption[],
): Record<string, string> {
  const parsed = buildCircuitoRegistrationSchema(categories).safeParse(input)
  return parsed.success ? {} : issuesByField(parsed.error.issues)
}

export interface FormError {
  field: "playerName" | "contactPhone" | "categories" | `partner:${string}`
  message: string
}

/** Errores por campo del formulario, en el orden en que se ven los campos. */
export function toFormErrors(
  fieldErrors: Readonly<Record<string, string>>,
  entries: readonly { categoryId: string }[],
): FormError[] {
  const errors: FormError[] = []
  const add = (field: FormError["field"], message: string | undefined) => {
    if (message && !errors.some((e) => e.field === field)) errors.push({ field, message })
  }
  add("playerName", fieldErrors.playerName)
  add("contactPhone", fieldErrors.contactPhone)
  add("categories", fieldErrors.entries)
  entries.forEach((_, i) => add("categories", fieldErrors[`entries.${i}.categoryId`]))
  entries.forEach(({ categoryId }, i) => add(`partner:${categoryId}`, fieldErrors[`entries.${i}.partnerName`]))
  return errors
}
