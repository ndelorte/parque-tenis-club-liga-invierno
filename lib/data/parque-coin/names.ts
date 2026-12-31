// Los nombres que muestra el panel de Parque Coin: los jugadores y qué dio cada moneda. Solo
// servidor, con la service role.

import { americanoName } from "@/lib/circuito/americanoPages"
import { americanoCategories, type AmericanoKind } from "@/lib/circuito/americanos"
import { categoryFullName } from "@/lib/circuito/tournamentLanding"
import { fetchAllRows } from "@/lib/data/fetchAll"
import { normalizeType } from "@/lib/data/mid-master/types"
import { editionLabel } from "@/lib/interparque/editions"
import { coinDay } from "@/lib/parque-coin/statement"
import type { CoinMovement } from "@/lib/parque-coin/types"
import { isUuid } from "@/lib/uuid"
import { createAdminClient } from "@/lib/supabase/admin"

const readError = (what: string, code?: string | null) => new Error(`No se pudieron leer ${what} (${code || "sin código"}).`)

export interface CoinPlayer {
  id: string
  displayName: string
  active: boolean
}

/** Todas las fichas, también las inactivas: alguna puede tener movimientos. */
export async function getCoinPlayers(): Promise<CoinPlayer[]> {
  const { data, error } = await fetchAllRows<{ id: string; display_name: string; active: boolean }>((from, to) =>
    createAdminClient().from("players").select("id, display_name, active").order("id").range(from, to),
  )
  if (error || !data) throw readError("los jugadores", (error as { code?: string } | null)?.code)
  return data.map((p) => ({ id: p.id, displayName: p.display_name, active: p.active }))
}

/** Una ficha, o a cuál se unió; null si no existe. */
export async function getCoinPlayer(id: string): Promise<{ player: CoinPlayer; mergedInto: string | null } | null> {
  if (!isUuid(id)) return null
  const db = createAdminClient()
  const [player, redirect] = await Promise.all([
    db.from("players").select("id, display_name, active").eq("id", id).maybeSingle(),
    db.from("player_redirects").select("new_player_id").eq("old_player_id", id).maybeSingle(),
  ])
  if (player.error || redirect.error) throw readError("los datos del jugador", (player.error ?? redirect.error)?.code)
  if (!player.data) return null
  const { display_name, active } = player.data
  return { player: { id, displayName: display_name, active }, mergedInto: redirect.data?.new_player_id ?? null }
}

/** El número de cada edición de Interparque, por id. */
export async function getInterparqueNumbers(): Promise<Map<string, number>> {
  const { data, error } = await createAdminClient().from("interparque_editions").select("id, number")
  if (error || !data) throw readError("las ediciones de Interparque", error?.code)
  return new Map(data.map((e) => [e.id, e.number]))
}

// Los ids van en la dirección de la consulta: de a pocos, para no pasar el largo máximo.
const CHUNK = 40

type Named = { id: string; name: string; type: string }
const categoryName = ({ name, type }: Named) => categoryFullName({ name, type: normalizeType(type) === "singles" ? "single" : "dobles" })
type InterparqueName = { first_name: string; last_name: string }
const personName = (p: InterparqueName) => `${p.first_name} ${p.last_name}`

/**
 * De dónde salió cada movimiento, por referencia: "Australia Open 2027, Single Caballeros
 * Segunda". Lo que ya no está en la base no figura.
 */
export async function getCoinOrigins(movements: readonly CoinMovement[]): Promise<Map<string, string>> {
  const db = createAdminClient()
  const origins = new Map<string, string>()

  async function name<Row extends { id: string }>(kind: string, table: string, columns: string, text: (row: Row) => string) {
    const prefix = `${kind}:`
    const ids = [...new Set(movements.map((m) => m.reference).filter((r) => r.startsWith(prefix)))].map((r) => r.slice(prefix.length))
    for (let i = 0; i < ids.length; i += CHUNK) {
      const { data, error } = await db.from(table).select(columns).in("id", ids.slice(i, i + CHUNK))
      if (error || !data) throw readError("los torneos de los movimientos", error?.code)
      for (const row of data as unknown as Row[]) origins.set(prefix + row.id, text(row))
    }
  }

  await Promise.all([
    name<Named & { circuito_editions: { name: string; year: number } }>(
      "circuito-categoria",
      "circuito_categories",
      "id, name, type, circuito_editions(name, year)",
      (c) => `${withYear(c.circuito_editions)}, ${categoryName(c)}`,
    ),
    name<Named & { mid_master_editions: { name: string; year: number } }>(
      "master-categoria",
      "mid_master_categories",
      "id, name, type, mid_master_editions(name, year)",
      (c) => `${withYear(c.mid_master_editions)}, ${categoryName(c)}`,
    ),
    name<{ id: string; category_slug: string; circuito_americanos: { date: string; kind: AmericanoKind } }>(
      "americano-categoria",
      "circuito_americano_categories",
      "id, category_slug, circuito_americanos(date, kind)",
      ({ category_slug, circuito_americanos: { date, kind } }) => {
        const category = americanoCategories(kind, Number(date.slice(0, 4))).find((c) => c.slug === category_slug)
        return `${americanoName(kind)} del ${coinDay(date)}${category ? `, ${categoryFullName(category)}` : ""}`
      },
    ),
    name<{ id: string; interparque_editions: { number: number }; player_a: InterparqueName; player_b: InterparqueName }>(
      "interparque-partido",
      "interparque_matches",
      "id, interparque_editions(number), player_a:interparque_players!player_a_id(first_name, last_name), player_b:interparque_players!player_b_id(first_name, last_name)",
      (m) => `Interparque, ${editionLabel(m.interparque_editions.number)}: ${personName(m.player_a)} contra ${personName(m.player_b)}`,
    ),
    name<{ id: string; number: number }>("interparque-edicion", "interparque_editions", "id, number", (e) => `Interparque, ${editionLabel(e.number)}`),
  ])
  return origins
}

const withYear = ({ name, year }: { name: string; year: number }) => (name.includes(String(year)) ? name : `${name} ${year}`)
