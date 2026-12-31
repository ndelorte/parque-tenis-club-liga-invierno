// Libro de Parque Coin (migración 038). Solo servidor: es dato privado (X1) y se lee y se
// escribe con la service role. Nada público puede importar este módulo, y es el único que toca
// las tablas parque_coin_* (__tests__/boundary.test.ts). El libro no se edita ni se borra.

import { MIGRATION_038_MESSAGE } from "@/lib/circuito/pendingMigrations"
import { fetchAllRows } from "@/lib/data/fetchAll"
import { getArgentinaDateKey } from "@/lib/dates/argentina"
import { coinBalance, redemptionProblem } from "@/lib/parque-coin/balance"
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
    const repeated = ledger.find((m) => m.reason === "redemption" && m.reference === input.reference && m.amount === -input.coins)
    if (repeated) return { ok: true, movementId: repeated.id }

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
    if (error.code !== "PC001") return failed(error)
  }
  return { ok: false, error: "El saldo cambió mientras se hacía el canje. Probá de nuevo." }
}
