// Ids de ejemplo: uuid válidos (el código los valida) que se reconocen a simple
// vista por el prefijo y que la base nunca genera.
const TABLE_CODES = {
  players: "0001",
  circuito_editions: "0002",
  circuito_categories: "0003",
  circuito_participants: "0004",
  circuito_matches: "0005",
  circuito_ranking_points: "0006",
  mid_master_editions: "0007",
  mid_master_categories: "0008",
  mid_master_groups: "0009",
  mid_master_participants: "000a",
  mid_master_matches: "000b",
  circuito_zone_tie_choices: "000c",
  circuito_americanos: "000d",
  circuito_americano_categories: "000e",
  circuito_americano_results: "000f",
  tournaments: "0010",
  categories: "0011",
  teams: "0012",
  team_players: "0013",
  rounds: "0014",
  series: "0015",
  court_matches: "0016",
  interparque_editions: "0017",
  interparque_players: "0018",
  interparque_matches: "0019",
} as const

export type IdFactory = (table: keyof typeof TABLE_CODES) => string

export function createIdFactory(): IdFactory {
  const counters = new Map<string, number>()
  return (table) => {
    const next = (counters.get(table) ?? 0) + 1
    counters.set(table, next)
    return `00000000-${TABLE_CODES[table]}-4000-8000-${String(next).padStart(12, "0")}`
  }
}
