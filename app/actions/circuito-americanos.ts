"use server"

// Americanos del Circuito (D49): lo que guarda el panel. Las reglas y las escrituras están
// en lib/circuito/americanos.ts y lib/data/circuito/americanos.ts.

import { z } from "zod"
import { isRequestFromAdmin } from "@/lib/auth/requireAdmin"
import { AMERICANO_KINDS, AMERICANO_STEPS, WINNER_TEAM_MAX, type AmericanoResult } from "@/lib/circuito/americanos"
import {
  createAmericano,
  saveAmericanoResults,
  setAmericanoCategories,
  setAmericanoDate,
  setAmericanoPublished,
  setAmericanoRegistrationClosesOn,
  setAmericanoRegistrationOpen,
  setAmericanoWinner,
  type AmericanoWriteResult,
} from "@/lib/data/circuito/americanos"
import { revalidateAmericanos } from "@/lib/data/circuito/revalidate"
import { creditCoinsLater } from "@/lib/data/parque-coin/credit"
import { isDateOnly } from "@/lib/dates/dateOnly"

const UNAUTHORIZED = { ok: false as const, error: "No autorizado." }
const INVALID = { ok: false as const, error: "Los datos no son válidos. Actualizá la página y probá de nuevo." }

const uuid = z.string().uuid()
const date = z.string().refine(isDateOnly)

// Valida, guarda, rearma las páginas y acredita lo que cambió. También si falló: puede haber guardado
// una parte. Un error inesperado se informa sin su detalle, que puede traer datos de una ficha.
async function save<Input, Result extends { ok: boolean }>(
  schema: z.ZodType<Input>,
  input: unknown,
  write: (input: Input) => Promise<Result>,
): Promise<Result | typeof INVALID> {
  const parsed = schema.safeParse(input)
  if (!parsed.success) return INVALID
  try {
    return await write(parsed.data)
  } catch {
    console.error("Americanos: error inesperado")
    return { ok: false, error: "No se pudo guardar el cambio. Probá de nuevo." }
  } finally {
    revalidateAmericanos()
    creditCoinsLater()
  }
}

const createSchema = z.object({ date, kind: z.enum(AMERICANO_KINDS) })

export async function createAmericanoAction(
  input: z.infer<typeof createSchema>,
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  return save(createSchema, input, createAmericano)
}

const dateSchema = z.object({ americanoId: uuid, date })

export async function setAmericanoDateAction(americanoId: string, date: string): Promise<AmericanoWriteResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  return save(dateSchema, { americanoId, date }, (i) => setAmericanoDate(i.americanoId, i.date))
}

const categoriesSchema = z.object({ americanoId: uuid, slugs: z.array(z.string().max(100)).max(50) })

export async function setAmericanoCategoriesAction(americanoId: string, slugs: string[]): Promise<AmericanoWriteResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  return save(categoriesSchema, { americanoId, slugs }, (i) => setAmericanoCategories(i.americanoId, i.slugs))
}

const resultsSchema = z.object({
  americanoCategoryId: uuid,
  results: z
    .array(z.object({ step: z.enum(AMERICANO_STEPS.map((s) => s.id)), playerIds: z.array(uuid).min(1).max(2) }))
    .max(200),
})

export async function saveAmericanoResultsAction(
  americanoCategoryId: string,
  results: AmericanoResult[],
): Promise<AmericanoWriteResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  return save(resultsSchema, { americanoCategoryId, results }, (i) => saveAmericanoResults(i.americanoCategoryId, i.results))
}

const publishedSchema = z.object({ americanoId: uuid, published: z.boolean() })

export async function setAmericanoPublishedAction(americanoId: string, published: boolean): Promise<AmericanoWriteResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  return save(publishedSchema, { americanoId, published }, (i) => setAmericanoPublished(i.americanoId, i.published))
}

const winnerSchema = z.object({ americanoId: uuid, name: z.string().trim().max(WINNER_TEAM_MAX).nullable() })

/** Equipo ganador del Aniversario; vacío, sin ganador. */
export async function setAmericanoWinnerAction(americanoId: string, name: string | null): Promise<AmericanoWriteResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  return save(winnerSchema, { americanoId, name }, (i) => setAmericanoWinner(i.americanoId, i.name))
}

const openSchema = z.object({ americanoId: uuid, open: z.boolean() })

export async function setAmericanoRegistrationOpenAction(americanoId: string, open: boolean): Promise<AmericanoWriteResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  return save(openSchema, { americanoId, open }, (i) => setAmericanoRegistrationOpen(i.americanoId, i.open))
}

const closesOnSchema = z.object({ americanoId: uuid, closesOn: date.nullable() })

export async function setAmericanoRegistrationClosesOnAction(
  americanoId: string,
  closesOn: string | null,
): Promise<AmericanoWriteResult> {
  if (!(await isRequestFromAdmin())) return UNAUTHORIZED
  return save(closesOnSchema, { americanoId, closesOn }, (i) => setAmericanoRegistrationClosesOn(i.americanoId, i.closesOn))
}
