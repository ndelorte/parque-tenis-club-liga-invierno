// Común a los scripts que simulan por defecto. Acá no va nada que escriba en la base.

import { createClient } from "@supabase/supabase-js"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs"
import { dirname, resolve, sep } from "path"
import { fetchAllRows } from "../../lib/data/fetchAll"
import { parseArgs } from "./utils"

// Cliente de la simulación: clave pública, solo lectura por RLS.
export function createReadClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) {
    throw new Error("Faltan NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY en .env.local")
  }
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } })
}

export type ReadClient = ReturnType<typeof createReadClient>

// Los informes llevan nombres de personas: nunca dentro del repo.
export function scriptArgs(argv: string[]) {
  const args = parseArgs(argv)
  const path = (name: string): string | null => {
    const value = args[name]
    if (value === undefined) return null
    if (typeof value !== "string") throw new Error(`Falta la ruta después de --${name}`)
    return resolve(value)
  }
  const out = path("out")
  if (out && (out + sep).startsWith(process.cwd() + sep)) {
    throw new Error("--out tiene que apuntar fuera del repositorio (el archivo lleva nombres de personas)")
  }
  if (typeof args.apply === "string") throw new Error(`--apply no lleva valor (recibido "${args.apply}")`)
  return { apply: args.apply === true, out, path }
}

export function writeOut(path: string, content: string, options: { overwrite: boolean } = { overwrite: true }) {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, content, { flag: options.overwrite ? "w" : "wx" })
}

// Informe de una corrida (empieza con "# "). Se puede volver a generar sobre
// otro informe, pero nunca pisa un archivo que no lo sea: con el mismo --out,
// una simulación borraría la reversión de una corrida real.
export function writeReport(path: string, report: string) {
  if (existsSync(path) && !readFileSync(path, "utf8").startsWith("# ")) {
    throw new Error(`${path} ya existe y no es un informe (¿es un archivo de reversión?). Elegí otro --out.`)
  }
  writeOut(path, report)
}

// La reversión se guarda antes de escribir en la base (no pisa una anterior) y,
// si la escritura termina, queda solo con lo efectivamente actualizado. Si se
// corta a mitad, queda la lista completa de lo que se iba a actualizar.
export async function applyWithRevert<T extends { id: string }>(
  out: string,
  rows: readonly T[],
  toCsv: (rows: readonly T[]) => string,
  apply: () => Promise<string[]>,
): Promise<string[]> {
  writeOut(out, toCsv(rows), { overwrite: false })
  const updated = await apply()
  const done = new Set(updated)
  writeOut(out, toCsv(rows.filter((r) => done.has(r.id))))
  return updated
}

export const readText = (path: string) => readFileSync(path, "utf8")

export async function readAll<T>(db: ReadClient, table: string, columns: string): Promise<T[]> {
  const { data, error } = await fetchAllRows<T>((from, to) => db.from(table).select(columns).order("id").range(from, to))
  if (error || !data) throw new Error(`No se pudo leer ${table}: ${error?.message ?? "sin datos"}`)
  return data
}

// `.in()` viaja en la URL: se pide de a tandas, cada una paginada.
export async function readWhereIn<T>(db: ReadClient, table: string, column: string, values: string[]): Promise<T[]> {
  const all: T[] = []
  for (let i = 0; i < values.length; i += 100) {
    const chunk = values.slice(i, i + 100)
    const { data, error } = await fetchAllRows<T>((from, to) =>
      db.from(table).select("*").in(column, chunk).order("id").range(from, to),
    )
    if (error || !data) throw new Error(`No se pudo leer ${table}: ${error?.message ?? "sin datos"}`)
    all.push(...data)
  }
  return all
}

export async function hasColumn(db: ReadClient, table: string, column: string): Promise<boolean> {
  const { error } = await db.from(table).select(column).limit(1)
  if (!error) return true
  if (error.code === "42703") return false
  throw new Error(`No se pudo leer ${table}.${column}: ${error.message}`)
}

export async function readActivePlayers(db: ReadClient) {
  const rows = await readAll<{ id: string; display_name: string; active: boolean }>(db, "players", "id, display_name, active")
  return rows.filter((p) => p.active).map((p) => ({ id: p.id, displayName: p.display_name }))
}

export function run(main: () => Promise<void>) {
  main().catch((e) => {
    console.error(`Error: ${e instanceof Error ? e.message : String(e)}`)
    process.exitCode = 1
  })
}
