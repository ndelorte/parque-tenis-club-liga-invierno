import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { AMERICANO_KINDS, AMERICANO_STEPS } from "@/lib/circuito/americanos"

// Migración 035. Las policies de escritura de todas las tablas las cuida
// rls-write-policies.test.ts, y que las inscripciones sigan privadas,
// circuito-registrations-private.test.ts.

const file = path.resolve(__dirname, "../migrations/035_circuito_americanos.sql")
const sql = readFileSync(file, "utf8").replace(/--[^\n]*/g, "").replace(/\s+/g, " ")
const statement = (start: string) => sql.slice(sql.indexOf(start), sql.indexOf(";", sql.indexOf(start)))

describe.each(["circuito_americanos", "circuito_americano_categories", "circuito_americano_results"])("%s", (table) => {
  it("RLS activada, lectura pública y ninguna escritura pública", () => {
    expect(sql).toContain(`alter table public.${table} enable row level security`)
    expect(sql).toContain(`revoke all on table public.${table} from public, anon, authenticated`)
    expect(sql).toContain(`grant select on table public.${table} to anon, authenticated`)
    expect(sql).toMatch(new RegExp(`create policy "public_select_${table}" on public\\.${table} for select using`))
  })
})

it("no da permisos de escritura ni de lectura de las inscripciones a la clave pública", () => {
  expect(sql).not.toMatch(/grant[^;]*(insert|update|delete)[^;]*\bto\b[^;]*\b(anon|authenticated)\b/i)
  expect(sql).not.toMatch(/(grant|policy)[^;]*circuito_registration/i)
  expect(sql.match(/create policy/g)).toHaveLength(3)
})

it("los resultados se leen recién con el americano terminado", () => {
  const policy = statement('create policy "public_select_circuito_americano_results"')
  expect(policy).toContain("c.id = circuito_americano_results.category_id and a.status = 'finished'")
  expect(policy).not.toMatch(/using \(true\)/)
})

it("las modalidades y los escalones son los del código, y el Aniversario no puede sumar", () => {
  const list = (values: readonly string[]) => values.map((v) => `'${v}'`).join(", ")
  expect(sql).toContain(`check (kind in (${list(AMERICANO_KINDS)}))`)
  expect(sql).toContain(`check (step in (${list(AMERICANO_STEPS.map((s) => s.id))}))`)
  expect(sql).toContain("check (kind <> 'aniversario' or not awards_points)")
})

it("un jugador no figura dos veces en la misma categoría", () => {
  expect(statement("create table if not exists public.circuito_americano_results")).toContain("unique (category_id, player_id)")
})

it("una inscripción es de una edición o de un americano, exactamente uno, y también cada categoría", () => {
  expect(sql).toContain("check (num_nonnulls(edition_id, americano_id) = 1)")
  expect(sql).toContain("check (num_nonnulls(category_id, americano_category_id) = 1)")
  expect(sql).toContain("alter column edition_id drop not null")
  expect(sql).toContain("alter column category_id drop not null")
})

it("se puede correr dos veces y no cambia ni borra ninguna fila", () => {
  expect(sql).not.toMatch(/create table (?!if not exists)/)
  expect(sql).not.toMatch(/create (unique )?index (?!if not exists)/)
  expect(sql).not.toMatch(/add column (?!if not exists)/)
  expect(sql.match(/add constraint/g)).toHaveLength(sql.match(/if not exists \(select 1 from pg_constraint/g)!.length)
  expect(sql).not.toMatch(/\b(update|insert into|delete from|truncate)\s+(table\s+)?public\./i)
  expect(sql).not.toMatch(/drop (table|column|policy|constraint)/i)
})
