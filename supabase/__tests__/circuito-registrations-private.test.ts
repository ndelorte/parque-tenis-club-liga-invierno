import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

// Las inscripciones del Circuito guardan el número de contacto: con la clave
// pública no se pueden leer ni escribir (X1, X2). rls-write-policies.test.ts cuida
// las policies de escritura de todas las tablas; acá, además, que no haya de lectura
// y que RLS esté activada.

const DIR = path.resolve(__dirname, "../migrations")
const sql = readdirSync(DIR)
  .filter((f) => f.endsWith(".sql"))
  .sort()
  .map((f) => readFileSync(path.join(DIR, f), "utf8").replace(/--[^\n]*/g, ""))
  .join("\n")

// public_form_submissions guarda la huella del origen de cada envío (X3).
describe.each(["circuito_registrations", "circuito_registration_categories", "public_form_submissions"])("%s", (table) => {
  it("tiene RLS activada, ninguna policy y ningún permiso para la clave pública", () => {
    expect(sql).toMatch(new RegExp(`create table if not exists public\\.${table} \\(`))
    expect(sql).toMatch(new RegExp(`alter table public\\.${table}\\s+enable row level security`))
    expect(sql).not.toMatch(new RegExp(`create policy[^;]*\\son\\s+(public\\.)?${table}\\b`, "i"))
    expect(sql).toMatch(new RegExp(`revoke all on table public\\.${table}\\s+from public, anon, authenticated`))
    expect(sql).not.toMatch(new RegExp(`grant[^;]*\\b${table}\\b[^;]*\\bto\\b[^;]*\\b(anon|authenticated|public)\\s*[,;]`, "i"))
  })
})
