// Acreditación automática de Parque Coin (M1, M6, M13). Lee todo lo jugado desde enero de 2027 y
// el libro, y agrega lo que falta: no importa qué cambió ni cuántas veces se corra. Solo servidor.
//
// Se llama con creditCoinsLater() desde cada acción del panel que cambia un resultado. Las páginas
// públicas nunca la llaman.

import { after } from "next/server"
import type { AmericanoKind, AmericanoStep } from "@/lib/circuito/americanos"
import { MIGRATION_038_MESSAGE, MIGRATION_039_MESSAGE } from "@/lib/circuito/pendingMigrations"
import { fetchAllRows } from "@/lib/data/fetchAll"
import { mayHaveTies, readTieChoices } from "@/lib/data/circuito/zoneTies"
import { panelMasterKind } from "@/lib/final-master/kinds"
import {
  americanoAwards,
  COINS_FROM,
  interparqueAwards,
  interparqueWithoutProfile,
  masterAwards,
  monthlyAwards,
  type AmericanoCategory,
  type InterparqueResults,
  type MasterCategory,
  type MonthlyCategory,
  type MonthlyTournament,
} from "@/lib/parque-coin/awards"
import { missingMovements } from "@/lib/parque-coin/reconcile"
import type { CoinAwards, CoinMovement, NewCoinMovement } from "@/lib/parque-coin/types"
import { isMissingTableError } from "@/lib/playoffs/migration022"
import { createAdminClient } from "@/lib/supabase/admin"
import { addCoinMovements, getCoinLedger, getCoinRules, getCoinStart } from "./index"

type Admin = ReturnType<typeof createAdminClient>
type Page = Parameters<typeof fetchAllRows>[0]

const FROM_YEAR = Number(COINS_FROM.slice(0, 4))

// ── Lecturas ─────────────────────────────────────────────────────────────────
// Completas o nada: un error lanza. Con una lista a medias, alguien perdería monedas.

async function readAll<T>(fetchPage: Page): Promise<T[]> {
  const { data, error } = await fetchAllRows<T>(fetchPage)
  if (error || !data) throw new Error((error as { code?: string } | null)?.code || "sin código")
  return data
}

// Los ids van en la dirección de la consulta: de a pocos, para no pasar el largo máximo.
const CHUNK = 40

/** Las filas de esas categorías, por categoría. */
async function readByCategory<T extends { category_id: string }>(db: Admin, table: string, ids: string[]): Promise<(id: string) => T[]> {
  const chunks = Array.from({ length: Math.ceil(ids.length / CHUNK) }, (_, i) => ids.slice(i * CHUNK, (i + 1) * CHUNK))
  const rows = await Promise.all(
    chunks.map((chunk) => readAll<T>((from, to) => db.from(table).select("*").in("category_id", chunk).order("id").range(from, to))),
  )
  const groups = Map.groupBy(rows.flat(), (r) => r.category_id)
  return (id) => groups.get(id) ?? []
}

async function readMonthly(db: Admin): Promise<MonthlyTournament[]> {
  const categories = await readAll<{ id: string; draw_size: number | null; circuito_editions: { id: string; year: number; month: number } }>(
    (from, to) =>
      db
        .from("circuito_categories")
        .select("id, draw_size, circuito_editions!inner(id, year, month)")
        .gte("circuito_editions.year", FROM_YEAR)
        .order("id")
        .range(from, to),
  )
  const ids = categories.map((c) => c.id)
  const withZones = categories.filter((c) => mayHaveTies(c.circuito_editions.year, c.draw_size)).map((c) => c.id)
  const [participantsOf, matchesOf, tieChoicesOf] = await Promise.all([
    readByCategory<MonthlyCategory["participants"][number]>(db, "circuito_participants", ids),
    readByCategory<MonthlyCategory["matches"][number]>(db, "circuito_matches", ids),
    readTieChoices("category_id", withZones, db),
  ])
  const editions = Map.groupBy(categories, (c) => c.circuito_editions.id)
  return [...editions.values()].map((own) => ({
    year: own[0].circuito_editions.year,
    month: own[0].circuito_editions.month,
    categories: own.map(({ id, draw_size }) => ({
      id,
      drawSize: draw_size,
      participants: participantsOf(id),
      matches: matchesOf(id),
      tieChoices: tieChoicesOf(id),
    })),
  }))
}

async function readMasters(db: Admin): Promise<MasterCategory[]> {
  const categories = await readAll<{ id: string; mid_master_editions: { slug: string; year: number; status: string } }>((from, to) =>
    db
      .from("mid_master_categories")
      .select("id, mid_master_editions!inner(slug, year, status)")
      .gte("mid_master_editions.year", FROM_YEAR)
      .order("id")
      .range(from, to),
  )
  const ids = categories.map((c) => c.id)
  const [participantsOf, matchesOf] = await Promise.all([
    readByCategory<MasterCategory["participants"][number] & { category_id: string }>(db, "mid_master_participants", ids),
    readByCategory<MasterCategory["matches"][number] & { category_id: string }>(db, "mid_master_matches", ids),
  ])
  return categories.flatMap(({ id, mid_master_editions: edition }) => {
    const kind = panelMasterKind(edition)
    if (!kind) return []
    return [{ id, kind, year: edition.year, published: edition.status !== "upcoming", participants: participantsOf(id), matches: matchesOf(id) }]
  })
}

async function readAmericanos(db: Admin): Promise<AmericanoCategory[]> {
  // Sin la migración 035 no hay ninguno.
  if (isMissingTableError((await db.from("circuito_americanos").select("id").limit(1)).error)) return []
  const categories = await readAll<{ id: string; circuito_americanos: { date: string; kind: AmericanoKind; status: string } }>((from, to) =>
    db
      .from("circuito_americano_categories")
      .select("id, circuito_americanos!inner(date, kind, status)")
      .gte("circuito_americanos.date", COINS_FROM)
      .order("id")
      .range(from, to),
  )
  const resultsOf = await readByCategory<{ category_id: string; player_id: string; step: AmericanoStep }>(
    db,
    "circuito_americano_results",
    categories.map((c) => c.id),
  )
  return categories.map(({ id, circuito_americanos: { date, kind, status } }) => ({
    id,
    date,
    kind,
    published: status === "finished",
    results: resultsOf(id),
  }))
}

async function readInterparque(db: Admin): Promise<InterparqueResults> {
  const read = <T>(table: string, columns: string) => readAll<T>((from, to) => db.from(table).select(columns).order("id").range(from, to))
  const [editions, players, matches] = await Promise.all([
    read<InterparqueResults["editions"][number]>("interparque_editions", "id, start_date, sundays_count"),
    read<InterparqueResults["players"][number]>("interparque_players", "id, edition_id, player_id, is_champion"),
    read<InterparqueResults["matches"][number]>(
      "interparque_matches",
      "id, edition_id, match_date, status, player_a_id, player_b_id, winner_player_id, is_walkover",
    ),
  ])
  return { editions, players, matches }
}

// ── Qué falta ────────────────────────────────────────────────────────────────

export interface PendingCoins {
  ledger: CoinMovement[]
  pending: NewCoinMovement[]
  unread: string[] // lo que no se pudo leer: no se evaluó ni se tocó
  /** Jugadores de Interparque que no cobran porque no tienen ficha, por edición. null: no se pudo leer. */
  withoutProfile: ReturnType<typeof interparqueWithoutProfile> | null
}

/** Qué le falta al libro para decir lo que hoy corresponde. Solo lee. */
export async function getPendingCoins(): Promise<PendingCoins> {
  const db = createAdminClient()
  // El libro primero: un partido de Interparque cargado y acreditado entre las dos lecturas no
  // puede parecer borrado (interparqueAwards).
  const ledger = await getCoinLedger()
  const rules = await getCoinRules()

  let withoutProfile: PendingCoins["withoutProfile"] = null
  const sources: [string, () => Promise<CoinAwards>][] = [
    ["los torneos mensuales", async () => monthlyAwards(await readMonthly(db), rules, ledger)],
    ["el Mid Master y el Final Master", async () => masterAwards(await readMasters(db), rules)],
    ["los americanos", async () => americanoAwards(await readAmericanos(db), rules)],
    [
      "Interparque",
      async () => {
        const results = await readInterparque(db)
        withoutProfile = interparqueWithoutProfile(results)
        return interparqueAwards(results, rules, ledger)
      },
    ],
  ]
  const results = await Promise.allSettled(sources.map(([, evaluate]) => evaluate()))
  const evaluated: CoinAwards = { awards: [], evaluated: [] }
  const unread: string[] = []
  results.forEach((result, i) => {
    if (result.status === "fulfilled") {
      evaluated.awards.push(...result.value.awards)
      evaluated.evaluated.push(...result.value.evaluated)
    } else {
      const what = sources[i][0]
      unread.push(what)
      console.error(`Parque Coin: no se pudo evaluar ${what}:`, result.reason instanceof Error ? result.reason.message : "sin detalle")
    }
  })
  return { ledger, pending: missingMovements(evaluated, ledger, new Date()), unread, withoutProfile }
}

// ── Acreditar ────────────────────────────────────────────────────────────────

const ROUNDS = 4

/**
 * Agrega lo que falta y vuelve a leer hasta que no falte nada: si dos corren a la vez, o un
 * resultado cambia en el medio, la última en escribir ve lo que hizo la otra. No hace nada si
 * falta una migración o si Parque Coin no empezó.
 */
export async function creditCoins(): Promise<{ ok: true; added: number; unread: string[] } | { ok: false; error: string }> {
  const start = await getCoinStart()
  if (start.migration !== null) return { ok: false, error: start.migration }
  if (!start.startedAt) return { ok: true, added: 0, unread: [] }

  let added = 0
  let error = "Se siguen cargando resultados mientras se acredita. Probá de nuevo en un momento."
  for (let round = 1; round <= ROUNDS; round++) {
    const { pending, unread } = await getPendingCoins()
    if (pending.length === 0) return { ok: true, added, unread }
    const saved = await addCoinMovements(pending)
    if (saved.ok) added += saved.added
    else error = saved.error // otra corrida pudo haber entrado primero: se vuelve a leer
  }
  return { ok: false, error }
}

/**
 * La única forma de acreditar desde una acción del panel: después de responder, sin demorarla ni
 * hacerla fallar. Corre también si la acción falló a mitad de camino. Si no se completa, el panel
 * de Parque Coin lo muestra y se puede volver a correr.
 */
export function creditCoinsLater(): void {
  try {
    after(async () => {
      const result = await creditCoins().catch((e: unknown) => ({ ok: false as const, error: e instanceof Error ? e.message : "error inesperado" }))
      // Que falte una migración es un estado previsto, no una falla.
      if (!result.ok && result.error !== MIGRATION_038_MESSAGE && result.error !== MIGRATION_039_MESSAGE) console.error("Parque Coin: no se completó la acreditación:", result.error)
    })
  } catch {
    console.error("Parque Coin: no se pudo programar la acreditación")
  }
}
