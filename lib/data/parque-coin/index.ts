// Libro de Parque Coin (migraciones 038 y 039). Solo servidor: es dato privado (X1) y se lee y
// se escribe con la service role. Nada público puede importar este módulo, y es el único que
// toca las tablas parque_coin_* (__tests__/boundary.test.ts). El libro no se edita ni se borra.
// La acreditación automática está en credit.ts.

import { MIGRATION_038_MESSAGE, MIGRATION_039_MESSAGE } from "@/lib/circuito/pendingMigrations"
import { fetchAllRows } from "@/lib/data/fetchAll"
import { getArgentinaDateKey } from "@/lib/dates/argentina"
import { coinBalance, lastValidDay, redemptionProblem } from "@/lib/parque-coin/balance"
import { reversalOf } from "@/lib/parque-coin/reconcile"
import type { CoinMovement, CoinRule, NewCoinMovement } from "@/lib/parque-coin/types"
import { isMissingTableError } from "@/lib/playoffs/migration022"
import { createAdminClient } from "@/lib/supabase/admin"
import type { Database } from "@/lib/supabase/types"

type Admin = ReturnType<typeof createAdminClient>
type MovementRow = Database["public"]["Tables"]["parque_coin_movements"]["Row"]
type MovementInsert = Database["public"]["Tables"]["parque_coin_movements"]["Insert"]
type RedeemArgs = Database["public"]["Functions"]["parque_coin_redeem"]["Args"]

type DbError = { code?: string | null; message: string } | null

const readError = (what: string, error: DbError) =>
  new Error(`No se pudo leer ${what} de Parque Coin (${error?.code || "sin código"}).`)

/** Si Parque Coin ya empezó: cuándo y quién lo decidió. `migration`: cuál falta correr, y no se puede usar. */
export type CoinStart = { migration: string } | { migration: null; startedAt: string | null; startedBy: string | null }

export async function getCoinStart(): Promise<CoinStart> {
  const db = createAdminClient()
  const [ledger, start] = await Promise.all([
    db.from("parque_coin_movements").select("id").limit(1),
    db.from("parque_coin_start").select("started_at, started_by").maybeSingle(),
  ])
  if (isMissingTableError(ledger.error)) return { migration: MIGRATION_038_MESSAGE }
  if (isMissingTableError(start.error)) return { migration: MIGRATION_039_MESSAGE }
  if (ledger.error || start.error) throw readError("el estado", ledger.error ?? start.error)
  return { migration: null, startedAt: start.data?.started_at ?? null, startedBy: start.data?.started_by ?? null }
}

/** Deja anotado que Parque Coin empezó. No se puede deshacer; si ya había empezado, no cambia nada. */
export async function saveCoinStart(startedBy: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error } = await createAdminClient().from("parque_coin_start").insert({ started_by: startedBy })
  if (isMissingTableError(error)) return { ok: false, error: MIGRATION_039_MESSAGE }
  return error && error.code !== "23505" ? failed(error) : { ok: true }
}

/** Las reglas de todas las fechas. Sin la migración, ninguna. */
export async function getCoinRules(): Promise<CoinRule[]> {
  const { data, error } = await createAdminClient().from("parque_coin_rules").select("id, concept, coins, valid_from").order("id")
  if (isMissingTableError(error)) return []
  if (error || !data) throw readError("las reglas", error)
  return data.map((r) => ({ id: r.id, concept: r.concept, coins: r.coins, validFrom: r.valid_from }))
}

/**
 * El libro en orden, entero o el de un jugador. Lo anotado en una ficha que después se unió a
 * otra sale a nombre de la vigente (ver lib/players/mergePlayers.ts). Sin la migración, vacío.
 */
export async function getCoinLedger(playerId?: string): Promise<CoinMovement[]> {
  return (await readLedger(createAdminClient(), playerId)) ?? []
}

// null: falta la migración.
async function readLedger(db: Admin, playerId?: string): Promise<CoinMovement[] | null> {
  // Las redirecciones primero: si una ficha se une entre las dos lecturas, faltan movimientos y
  // parque_coin_redeem lo nota.
  const redirects = await fetchAllRows<{ old_player_id: string; new_player_id: string }>((from, to) => {
    const query = db.from("player_redirects").select("old_player_id, new_player_id")
    return (playerId ? query.eq("new_player_id", playerId) : query).order("old_player_id").range(from, to)
  })
  if (redirects.error && !isMissingTableError(redirects.error)) throw readError("las fichas unidas", redirects.error)
  const current = new Map((redirects.data ?? []).map((r) => [r.old_player_id, r.new_player_id]))

  const { data, error } = await fetchAllRows<MovementRow>((from, to) => {
    const query = db
      .from("parque_coin_movements")
      .select("id, player_id, amount, reason, reference, revision, rule_id, reverses_id, credited_at, expires_on, detail, created_by")
    return (playerId ? query.in("player_id", [playerId, ...current.keys()]) : query).order("id").range(from, to)
  })
  if (isMissingTableError(error)) return null
  if (error || !data) throw readError("el libro", error)
  return data.map((row) => ({
    id: row.id,
    playerId: current.get(row.player_id) ?? row.player_id,
    recordedPlayerId: row.player_id,
    amount: row.amount,
    reason: row.reason,
    reference: row.reference,
    revision: row.revision,
    ruleId: row.rule_id,
    reversesId: row.reverses_id,
    creditedAt: row.credited_at,
    expiresOn: row.expires_on,
    detail: row.detail,
    createdBy: row.created_by,
  }))
}

type Saved<T> = ({ ok: true } & T) | { ok: false; error: string }

const failed = (error: DbError): { ok: false; error: string } => {
  // PGRST202 y 42883: la función no existe.
  if (isMissingTableError(error) || error?.code === "PGRST202" || error?.code === "42883") return { ok: false, error: MIGRATION_038_MESSAGE }
  console.error("Parque Coin: no se guardó un movimiento:", error?.code || "sin código")
  return { ok: false, error: "No se pudo guardar en el libro de Parque Coin. Probá de nuevo." }
}

const BATCH = 500

/**
 * Agrega movimientos, en ese orden. Los que ya están (mismo jugador, motivo, referencia y
 * revisión) se saltean. Si una tanda falla, las anteriores quedan: volver a conciliar completa.
 */
export async function addCoinMovements(movements: readonly NewCoinMovement[]): Promise<Saved<{ added: number }>> {
  const db = createAdminClient()
  let added = 0
  for (let from = 0; from < movements.length; from += BATCH) {
    const rows: MovementInsert[] = movements.slice(from, from + BATCH).map((m) => ({
      player_id: m.playerId,
      amount: m.amount,
      reason: m.reason,
      reference: m.reference,
      revision: m.revision,
      rule_id: m.ruleId,
      reverses_id: m.reversesId,
      credited_at: m.creditedAt,
      expires_on: m.expiresOn,
      detail: m.detail,
      created_by: m.createdBy,
    }))
    const { data, error } = await db
      .from("parque_coin_movements")
      .upsert(rows, { onConflict: "player_id,reason,reference,revision", ignoreDuplicates: true })
      .select("id")
    if (error) return failed(error)
    added += data?.length ?? 0
  }
  return { ok: true, added }
}

const ATTEMPTS = 3
// Se vuelve a leer y a probar: el libro cambió desde que se leyó (PC001), el mismo pedido entró
// a la vez (PC003 y PC004: la lectura siguiente dice cómo quedó) o hubo un interbloqueo (40P01).
const RETRY = ["PC001", "PC003", "PC004", "40P01"]

const ANNULLED = "Ese canje ya se anuló: actualizá la página y cargá uno nuevo."
const repeatedWithOther = (coins: number) =>
  `Ese pedido ya se guardó por ${coins}: no se cambió nada. Actualizá la página antes de cargar otro.`

/**
 * Canje de un jugador, con su ficha vigente. `reference` identifica el pedido: repetirlo no
 * descuenta dos veces. El saldo se calcula acá (coinBalance) y la base lo acepta solo si el
 * libro sigue igual; si cambió en el medio, se vuelve a leer.
 */
export async function redeemCoins(input: {
  playerId: string
  coins: number
  reference: string
  detail: string | null
  createdBy: string
}): Promise<Saved<{ movementId: number }>> {
  const db = createAdminClient()
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    const ledger = await readLedger(db, input.playerId)
    if (!ledger) return { ok: false, error: MIGRATION_038_MESSAGE }
    const repeated = ledger.find((m) => m.reason === "redemption" && m.reference === input.reference)
    if (repeated) {
      if (ledger.some((m) => m.reversesId === repeated.id)) return { ok: false, error: ANNULLED }
      if (repeated.amount !== -input.coins) return { ok: false, error: repeatedWithOther(-repeated.amount) }
      return { ok: true, movementId: repeated.id }
    }

    const day = getArgentinaDateKey()
    const { available } = coinBalance(ledger, day)
    const problem = redemptionProblem(input.coins, available)
    if (problem) return { ok: false, error: problem }

    const args: RedeemArgs = {
      p_player_id: input.playerId,
      p_coins: input.coins,
      p_reference: input.reference,
      p_detail: input.detail,
      p_created_by: input.createdBy,
      p_balance: available,
      p_movements_read: ledger.length,
      p_day: day,
    }
    const { data, error } = await db.rpc("parque_coin_redeem", args)
    if (!error) return { ok: true, movementId: data as number }
    if (!RETRY.includes(error.code)) return failed(error)
  }
  return { ok: false, error: "El saldo cambió mientras se hacía el canje. Probá de nuevo." }
}

/**
 * Anula un canje: las monedas vuelven con el vencimiento que tenían. Anularlo dos veces es lo
 * mismo que una.
 */
export async function annulRedemption(input: {
  playerId: string
  movementId: number
  detail: string
  createdBy: string
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const ledger = await readLedger(createAdminClient(), input.playerId)
  if (!ledger) return { ok: false, error: MIGRATION_038_MESSAGE }
  const redemption = ledger.find((m) => m.id === input.movementId && m.reason === "redemption")
  if (!redemption) return { ok: false, error: "No se encontró el canje. Actualizá la página." }
  if (ledger.some((m) => m.reversesId === redemption.id)) return { ok: true }
  const saved = await addCoinMovements([reversalOf(redemption, new Date(), input)])
  return saved.ok ? { ok: true } : saved
}

/**
 * Ajuste a mano, que suma o resta. El que resta no puede ser mayor al saldo. `reference`
 * identifica el pedido, como en un canje.
 */
export async function adjustCoins(input: {
  playerId: string
  coins: number // con signo
  reference: string
  detail: string
  createdBy: string
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const db = createAdminClient()
  const merged = await db.from("player_redirects").select("new_player_id").eq("old_player_id", input.playerId).maybeSingle()
  if (merged.error) return failed(merged.error)
  if (merged.data) return { ok: false, error: "Esta ficha se unió a otra: el ajuste va en la que quedó." }

  const ledger = await readLedger(db, input.playerId)
  if (!ledger) return { ok: false, error: MIGRATION_038_MESSAGE }
  const repeated = ledger.find((m) => m.reason === "adjustment" && m.reference === input.reference)
  if (repeated) return repeated.amount === input.coins ? { ok: true } : { ok: false, error: repeatedWithOther(repeated.amount) }

  const now = new Date()
  const today = getArgentinaDateKey(now)
  const { available } = coinBalance(ledger, today)
  if (-input.coins > available) return { ok: false, error: `No se puede restar más que el saldo, que es de ${available}.` }
  const saved = await addCoinMovements([
    {
      playerId: input.playerId,
      amount: input.coins,
      reason: "adjustment",
      reference: input.reference,
      revision: 1,
      ruleId: null,
      reversesId: null,
      creditedAt: now.toISOString(),
      expiresOn: input.coins > 0 ? lastValidDay(today) : null,
      detail: input.detail,
      createdBy: input.createdBy,
    },
  ])
  return saved.ok ? { ok: true } : saved
}
