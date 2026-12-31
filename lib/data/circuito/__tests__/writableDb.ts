// Supabase en memoria que también escribe, para probar lib/data de punta a punta.
// Una tabla que no está en `db` responde como una migración sin aplicar.

export type Row = Record<string, unknown>
export type Db = Record<string, Row[]>

export function writableClient(db: Db) {
  let nextId = 1
  const missing = { data: null, error: { code: "PGRST205", message: "Could not find the table" }, count: null }

  function from(name: string) {
    const filters: ((r: Row) => boolean)[] = []
    let op: "select" | "delete" | "update" | "insert" | "upsert" = "select"
    let payload: Row[] = []
    let keys: string[] = []
    let head = false
    let single = false

    const run = () => {
      const rows = db[name]
      if (!rows) return missing
      const hit = rows.filter((r) => filters.every((f) => f(r)))
      if (op === "insert" || op === "upsert") {
        const saved = payload.map((p) => {
          const same = op === "upsert" ? rows.find((r) => keys.every((k) => r[k] === p[k])) : undefined
          if (same) return Object.assign(same, p)
          const row = { id: `id${nextId++}`, ...p }
          rows.push(row)
          return row
        })
        return { data: single ? saved[0] : saved, error: null, count: null }
      }
      if (op === "delete") db[name] = rows.filter((r) => !hit.includes(r))
      if (op === "update") hit.forEach((r) => Object.assign(r, payload[0]))
      const data = head ? null : single ? (hit[0] ?? null) : hit.map((r) => ({ ...r }))
      return { data, error: null, count: hit.length }
    }
    const write = (kind: typeof op) => (p: Row | Row[], options?: { onConflict?: string }) => {
      op = kind
      payload = Array.isArray(p) ? p : [p]
      keys = options?.onConflict?.split(",") ?? []
      return q
    }
    const where = (test: (r: Row) => boolean) => (filters.push(test), q)
    const q = {
      select: (_columns?: string, options?: { head?: boolean }) => ((head = !!options?.head), q),
      insert: write("insert"),
      upsert: write("upsert"),
      update: write("update"),
      delete: () => ((op = "delete"), q),
      eq: (k: string, v: unknown) => where((r) => r[k] === v),
      neq: (k: string, v: unknown) => where((r) => r[k] !== v),
      in: (k: string, v: readonly unknown[]) => where((r) => v.includes(r[k])),
      is: (k: string, v: unknown) => where((r) => (r[k] ?? null) === v),
      not: (k: string, operator: "is" | "in", v: unknown) =>
        operator === "in"
          ? where((r) => !String(v).slice(1, -1).split(",").includes(String(r[k])))
          : where((r) => (r[k] ?? null) !== v),
      like: (k: string, v: string) => where((r) => String(r[k]).startsWith(v.replace(/%$/, ""))),
      // "a.not.is.null,b.in.(x,y)"; cualquier otra condición cuenta como que se cumple.
      or: (conditions: string) =>
        where((r) =>
          (conditions.match(/[^,(]+(\([^)]*\))?/g) ?? []).some((condition) => {
            const [, notNull] = /^(\w+)\.not\.is\.null$/.exec(condition) ?? []
            const [, column, values] = /^(\w+)\.in\.\(([^)]*)\)$/.exec(condition) ?? []
            if (notNull) return (r[notNull] ?? null) !== null
            return column ? values.split(",").includes(String(r[column])) : true
          }),
        ),
      range: () => q,
      order: () => q,
      limit: () => q,
      single: () => ((single = true), q),
      maybeSingle: () => ((single = true), q),
      then: (resolve: (value: unknown) => unknown, reject?: (e: unknown) => unknown) =>
        Promise.resolve().then(run).then(resolve, reject),
    }
    return q
  }
  return { from }
}
