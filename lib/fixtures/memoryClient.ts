// Cliente de solo lectura con la forma de supabase-js que usa lib/data/*, sobre
// tablas en memoria. Imita a PostgREST en lo que cambia el resultado (tope de
// 1000 filas, nulos en el orden, columnas inexistentes). Lo que no está
// implementado falla en vez de ignorarse: un filtro salteado mostraría datos
// equivocados sin avisar.

export type FixtureRow = Record<string, unknown>
export type FixtureTables = Record<string, FixtureRow[]>

// En lugar de las filas de una tabla: no existe, como con una migración sin correr.
export const MISSING_TABLE: FixtureRow[] = []

interface QueryError {
  code: string
  message: string
}
interface QueryResult {
  data: unknown
  error: QueryError | null
  count: number | null
}
type Predicate = (row: FixtureRow) => boolean

const MAX_ROWS = 1000

// Relaciones que se pueden embeber en un select: tabla → relación → columna.
const RELATIONS: Record<string, Record<string, string>> = {
  circuito_ranking_points: {
    players: "player_id",
    circuito_categories: "category_id",
    circuito_editions: "edition_id",
  },
  circuito_categories: { circuito_editions: "edition_id" },
  circuito_participants: { circuito_categories: "category_id" },
  circuito_matches: { circuito_categories: "category_id" },
  circuito_americano_results: { players: "player_id", circuito_americano_categories: "category_id" },
  team_players: { players: "player_id" },
}
// Y las de uno a muchos: la columna está en la tabla relacionada, y el resultado es una lista.
const CHILDREN: Record<string, Record<string, string>> = {
  rounds: { series: "round_id" },
  series: { court_matches: "series_id" },
  teams: { team_players: "team_id" },
}

interface Selection {
  columns: string[] // "*" = todas
  embeds: Embed[]
}
// "alias:tabla!columna!inner(...)". La columna dice por cuál se llega si hay varias a la misma tabla.
interface Embed {
  alias: string
  name: string
  foreignKey?: string
  inner: boolean
  selection: Selection
}

class MissingColumn extends Error {}
class MissingTable extends Error {}

// Corta por comas que no estén dentro de paréntesis.
function splitTopLevel(text: string): string[] {
  const parts: string[] = []
  let depth = 0
  let current = ""
  for (const char of text) {
    if (char === "(") depth++
    if (char === ")") depth--
    if (char === "," && depth === 0) {
      parts.push(current)
      current = ""
    } else current += char
  }
  return [...parts, current].map((p) => p.trim()).filter(Boolean)
}

function parseSelection(text: string): Selection {
  const selection: Selection = { columns: [], embeds: [] }
  for (const part of splitTopLevel(text)) {
    const embed = /^(?:(\w+):)?(\w+)(?:!(?!inner\b)(\w+))?(!inner)?\(([\s\S]*)\)$/.exec(part)
    if (embed) {
      const [, alias, name, foreignKey, inner, columns] = embed
      selection.embeds.push({ alias: alias ?? name, name, foreignKey, inner: !!inner, selection: parseSelection(columns) })
    } else if (part === "*" || /^\w+$/.test(part)) selection.columns.push(part)
    else throw new Error(`[fixtures] select no soportado: "${part}"`)
  }
  return selection
}

function readColumn(table: string, row: FixtureRow, column: string): unknown {
  if (!(column in row)) throw new MissingColumn(`column ${table}.${column} does not exist`)
  return row[column]
}

function compare(a: unknown, b: unknown): number {
  if (typeof a === "number" && typeof b === "number") return a - b
  return String(a).localeCompare(String(b), "es")
}

function likeToRegExp(pattern: string): RegExp {
  const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  return new RegExp(`^${escaped.replace(/%/g, "[\\s\\S]*").replace(/_/g, "[\\s\\S]")}$`)
}

// Lista "(a,b)" de los filtros que PostgREST recibe como texto.
const parseList = (value: unknown) =>
  Array.isArray(value) ? value.map(String) : String(value).replace(/^\(|\)$/g, "").split(",")

// Como en SQL, una comparación con null nunca se cumple (salvo `is`).
function matches(operator: string, value: unknown, expected: unknown): boolean {
  if (operator === "is") return value === (expected === "null" ? null : expected)
  if (value === null) return false
  switch (operator) {
    case "eq":
      return String(value) === String(expected)
    case "neq":
      return String(value) !== String(expected)
    case "gt":
      return compare(value, expected) > 0
    case "gte":
      return compare(value, expected) >= 0
    case "lt":
      return compare(value, expected) < 0
    case "lte":
      return compare(value, expected) <= 0
    case "like":
      return likeToRegExp(String(expected)).test(String(value))
    case "in":
      return parseList(expected).includes(String(value))
    default:
      throw new Error(`[fixtures] operador no soportado: "${operator}"`)
  }
}

function readOnly(): never {
  throw new Error("Datos de ejemplo activos (CIRCUITO_FIXTURES): son de solo lectura, no se puede escribir.")
}

const idIndexes = new WeakMap<FixtureRow[], Map<unknown, FixtureRow>>()

function findById(rows: FixtureRow[], id: unknown): FixtureRow | null {
  let index = idIndexes.get(rows)
  if (!index) {
    index = new Map(rows.map((r) => [r.id, r]))
    idIndexes.set(rows, index)
  }
  return index.get(id) ?? null
}

class FixtureQuery implements PromiseLike<QueryResult> {
  private selection: Selection = { columns: ["*"], embeds: [] }
  private predicates: Predicate[] = []
  private orders: { column: string; ascending: boolean; nullsFirst: boolean }[] = []
  private from = 0
  private to = MAX_ROWS - 1
  private rowMode: "many" | "single" | "maybeSingle" = "many"
  private withCount = false
  private head = false

  constructor(
    private readonly tables: FixtureTables,
    private readonly table: string,
  ) {}

  insert = readOnly
  update = readOnly
  upsert = readOnly
  delete = readOnly

  select(columns = "*", options?: { count?: "exact"; head?: boolean }) {
    this.selection = parseSelection(columns)
    this.withCount = options?.count === "exact"
    this.head = !!options?.head
    return this
  }

  in(column: string, values: readonly unknown[]) {
    return this.where(column, "in", values)
  }

  eq = (column: string, value: unknown) => this.where(column, "eq", value)
  neq = (column: string, value: unknown) => this.where(column, "neq", value)
  gt = (column: string, value: unknown) => this.where(column, "gt", value)
  gte = (column: string, value: unknown) => this.where(column, "gte", value)
  lt = (column: string, value: unknown) => this.where(column, "lt", value)
  lte = (column: string, value: unknown) => this.where(column, "lte", value)
  like = (column: string, value: string) => this.where(column, "like", value)
  is = (column: string, value: boolean | null) => this.where(column, "is", value)

  not(column: string, operator: string, value: unknown) {
    this.predicates.push((row) => {
      const current = this.resolve(row, column)
      return (current !== null || operator === "is") && !matches(operator, current, value)
    })
    return this
  }

  // Sintaxis de texto de PostgREST: "a.eq.1,b.in.(2,3)".
  or(filters: string) {
    const conditions = splitTopLevel(filters).map((filter) => {
      const parsed = /^(\w+)\.(\w+)\.([\s\S]*)$/.exec(filter)
      if (!parsed) throw new Error(`[fixtures] filtro or no soportado: "${filter}"`)
      return parsed
    })
    this.predicates.push((row) =>
      conditions.some(([, column, operator, value]) => matches(operator, this.resolve(row, column), value)),
    )
    return this
  }

  order(column: string, options?: { ascending?: boolean; nullsFirst?: boolean }) {
    const ascending = options?.ascending ?? true
    this.orders.push({ column, ascending, nullsFirst: options?.nullsFirst ?? !ascending })
    return this
  }

  limit(count: number) {
    this.to = Math.min(this.to, this.from + count - 1)
    return this
  }

  range(from: number, to: number) {
    this.from = from
    this.to = Math.min(to, from + MAX_ROWS - 1)
    return this
  }

  single() {
    this.rowMode = "single"
    return this
  }

  maybeSingle() {
    this.rowMode = "maybeSingle"
    return this
  }

  then<A = QueryResult, B = never>(
    onFulfilled?: ((value: QueryResult) => A | PromiseLike<A>) | null,
    onRejected?: ((reason: unknown) => B | PromiseLike<B>) | null,
  ): PromiseLike<A | B> {
    return Promise.resolve()
      .then(() => this.run())
      .then(onFulfilled, onRejected)
  }

  private where(column: string, operator: string, value: unknown) {
    this.predicates.push((row) => matches(operator, this.resolve(row, column), value))
    return this
  }

  // Valor de una columna propia o de una relación embebida ("relacion.columna").
  private resolve(row: FixtureRow, path: string): unknown {
    const [relation, column] = path.split(".")
    if (column === undefined) return readColumn(this.table, row, path)
    if (!this.selection.embeds.some((e) => e.name === relation && e.inner)) {
      throw new Error(`[fixtures] "${path}" filtra por una relación que no está en el select como ${relation}!inner`)
    }
    const related = this.related(this.table, row, relation)
    return related ? readColumn(relation, related, column) : null
  }

  private related(table: string, row: FixtureRow, relation: string, foreignKey = RELATIONS[table]?.[relation]): FixtureRow | null {
    if (!foreignKey) throw new Error(`[fixtures] relación no soportada: ${table} → ${relation}`)
    return findById(this.tables[relation] ?? [], row[foreignKey])
  }

  private project(table: string, row: FixtureRow, selection: Selection): FixtureRow | null {
    const out: FixtureRow = {}
    for (const column of selection.columns) {
      if (column === "*") Object.assign(out, row)
      else out[column] = readColumn(table, row, column)
    }
    for (const embed of selection.embeds) {
      const childKey = CHILDREN[table]?.[embed.name]
      if (childKey) {
        const children = (this.tables[embed.name] ?? []).filter((child) => child[childKey] === row.id)
        out[embed.alias] = children.map((child) => this.project(embed.name, child, embed.selection)).filter((child) => child !== null)
        continue
      }
      const related = this.related(table, row, embed.name, embed.foreignKey)
      const projected = related && this.project(embed.name, related, embed.selection)
      if (!projected && embed.inner) return null
      out[embed.alias] = projected
    }
    return out
  }

  private sort(rows: FixtureRow[]): FixtureRow[] {
    return [...rows].sort((a, b) => {
      for (const { column, ascending, nullsFirst } of this.orders) {
        const [x, y] = [readColumn(this.table, a, column), readColumn(this.table, b, column)]
        if (x === y) continue
        if (x === null) return nullsFirst ? -1 : 1
        if (y === null) return nullsFirst ? 1 : -1
        const result = compare(x, y)
        if (result !== 0) return ascending ? result : -result
      }
      return 0
    })
  }

  private run(): QueryResult {
    try {
      if (this.tables[this.table] === MISSING_TABLE) throw new MissingTable(`Could not find the table ${this.table}`)
      const found = (this.tables[this.table] ?? []).filter((row) => this.predicates.every((p) => p(row)))
      const rows = this.sort(found)
        .map((row) => this.project(this.table, row, this.selection))
        .filter((row): row is FixtureRow => row !== null)
      const count = this.withCount ? rows.length : null
      if (this.head) return { data: null, error: null, count }

      const page = rows.slice(this.from, this.to + 1)
      if (this.rowMode === "many") return { data: page, error: null, count }
      if (page.length === 1 || (page.length === 0 && this.rowMode === "maybeSingle")) {
        return { data: page[0] ?? null, error: null, count }
      }
      return { data: null, error: { code: "PGRST116", message: `Se esperaba una fila y hay ${page.length}` }, count }
    } catch (error) {
      // Mismo código que Postgres: lo que tolera migraciones sin correr se
      // comporta igual que con la base.
      if (error instanceof MissingColumn) return { data: null, error: { code: "42703", message: error.message }, count: null }
      if (error instanceof MissingTable) return { data: null, error: { code: "PGRST205", message: error.message }, count: null }
      throw error
    }
  }
}

export interface FixtureClient {
  from(table: string): FixtureQuery
}

// Una tabla que no está en los datos de ejemplo (Liga, Interparque) devuelve
// vacío: esas secciones se ven sin datos, nunca con datos reales.
export function createMemoryClient(tables: FixtureTables): FixtureClient {
  return { from: (table) => new FixtureQuery(tables, table) }
}
