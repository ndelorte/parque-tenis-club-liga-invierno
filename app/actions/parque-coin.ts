"use server"

// Parque Coin: lo que se hace a mano desde el panel (M7). Las reglas y las escrituras están en
// lib/parque-coin y lib/data/parque-coin. La acreditación automática no pasa por acá: la llaman
// las acciones que cambian un resultado (creditCoinsLater).

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { requireAdminActor } from "@/lib/auth/requireAdmin"
import { adjustCoins, annulRedemption, getCoinStart, redeemCoins, saveCoinStart } from "@/lib/data/parque-coin"
import { creditCoins } from "@/lib/data/parque-coin/credit"
import { MAX_COINS_BY_HAND, MAX_COIN_DETAIL, coinsText } from "@/lib/parque-coin/statement"
import { joinList } from "@/lib/circuito/tournamentLanding"

type ActionResult = { ok: true; notice?: string } | { ok: false; error: string }

const UNAUTHORIZED = { ok: false as const, error: "No autorizado." }
const FAILED = { ok: false as const, error: "No se pudo completar. Probá de nuevo." }

// Un error inesperado se informa sin su detalle. La página se rearma también si falló: puede
// haber quedado guardada una parte.
async function run(write: () => Promise<ActionResult>): Promise<ActionResult> {
  try {
    return await write()
  } catch {
    console.error("Parque Coin: error inesperado en el panel")
    return FAILED
  } finally {
    revalidatePath("/panel-circuito/parque-coin", "layout")
  }
}

/** Con los datos validados y Parque Coin ya empezado: antes no hay nada que canjear ni ajustar. */
async function byHand<Input>(schema: z.ZodType<Input>, input: unknown, write: (input: Input) => Promise<{ ok: true } | { ok: false; error: string }>) {
  const parsed = schema.safeParse(input)
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0].message }
  return run(async () => {
    const start = await getCoinStart()
    if (start.migration !== null) return { ok: false, error: start.migration }
    if (!start.startedAt) return { ok: false, error: "Parque Coin todavía no empezó." }
    const result = await write(parsed.data)
    return result.ok ? { ok: true } : result
  })
}

async function credit(): Promise<ActionResult> {
  const result = await creditCoins()
  if (!result.ok) return result
  if (result.unread.length > 0) return { ok: false, error: `No se pudieron leer ${joinList(result.unread)}. Lo demás se acreditó: probá de nuevo.` }
  return { ok: true, notice: result.added > 0 ? "Listo: se acreditó lo que faltaba." : "No faltaba acreditar nada." }
}

/** Empezar a acreditar (M13). Acredita todo lo jugado desde enero; no se puede deshacer. */
export async function startCoinsAction(): Promise<ActionResult> {
  const actor = await requireAdminActor()
  if (!actor) return UNAUTHORIZED
  return run(async () => {
    const saved = await saveCoinStart(actor)
    if (!saved.ok) return saved
    const credited = await credit().catch(() => FAILED)
    return credited.ok ? credited : { ok: false, error: `Parque Coin empezó, pero faltó acreditar una parte. ${credited.error}` }
  })
}

/** Volver a correr la acreditación a mano. */
export async function creditCoinsAction(): Promise<ActionResult> {
  if (!(await requireAdminActor())) return UNAUTHORIZED
  return run(credit)
}

const INVALID = "Los datos no son válidos. Actualizá la página y probá de nuevo."
const uuid = z.string(INVALID).uuid(INVALID)
const coins = z.number(INVALID).int("La cantidad tiene que ser un número entero.").max(MAX_COINS_BY_HAND, `La cantidad puede ser hasta ${coinsText(MAX_COINS_BY_HAND)}.`)
const detail = z.string(INVALID).trim().max(MAX_COIN_DETAIL, `El texto puede tener hasta ${MAX_COIN_DETAIL} letras.`)
const reason = detail.min(1, "Escribí el motivo.")

// `requestId` se crea una vez por formulario: un doble clic o un reintento son el mismo pedido.
const redeemSchema = z.object({
  playerId: uuid,
  coins: coins.min(1, "La cantidad a canjear tiene que ser mayor a 0."),
  detail,
  requestId: uuid,
})

export async function redeemCoinsAction(input: z.infer<typeof redeemSchema>): Promise<ActionResult> {
  const actor = await requireAdminActor()
  if (!actor) return UNAUTHORIZED
  return byHand(redeemSchema, input, ({ playerId, coins, detail, requestId }) =>
    redeemCoins({ playerId, coins, detail: detail || null, reference: requestId, createdBy: actor }),
  )
}

const annulSchema = z.object({ playerId: uuid, movementId: z.number(INVALID).int(INVALID).positive(INVALID), detail: reason })

export async function annulRedemptionAction(input: z.infer<typeof annulSchema>): Promise<ActionResult> {
  const actor = await requireAdminActor()
  if (!actor) return UNAUTHORIZED
  return byHand(annulSchema, input, (i) => annulRedemption({ ...i, createdBy: actor }))
}

const adjustSchema = z.object({
  playerId: uuid,
  coins: coins.min(-MAX_COINS_BY_HAND, `La cantidad puede ser hasta ${coinsText(MAX_COINS_BY_HAND)}.`).refine((n) => n !== 0, "La cantidad tiene que ser mayor a 0."),
  detail: reason,
  requestId: uuid,
})

export async function adjustCoinsAction(input: z.infer<typeof adjustSchema>): Promise<ActionResult> {
  const actor = await requireAdminActor()
  if (!actor) return UNAUTHORIZED
  return byHand(adjustSchema, input, ({ requestId, ...i }) => adjustCoins({ ...i, reference: requestId, createdBy: actor }))
}
