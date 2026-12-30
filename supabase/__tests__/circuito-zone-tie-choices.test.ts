import { readFileSync } from "node:fs"
import path from "node:path"
import { expect, it } from "vitest"

// Quién pasa en un empate de zona se lee con la clave pública (lo usa la página del
// torneo) y no se puede escribir con ella. Las policies de escritura de todas las
// tablas las cuida rls-write-policies.test.ts.

const file = path.resolve(__dirname, "../migrations/033_circuito_empates_de_zona.sql")
const sql = readFileSync(file, "utf8").replace(/--[^\n]*/g, "")
const TABLE = "public\\.circuito_zone_tie_choices"

it("RLS activada, lectura pública y ninguna escritura pública", () => {
  expect(sql).toMatch(new RegExp(`alter table ${TABLE} enable row level security`))
  expect(sql).toMatch(new RegExp(`revoke all on table ${TABLE} from public, anon, authenticated`))
  expect(sql).toMatch(new RegExp(`grant select on table ${TABLE} to anon, authenticated`))
  expect(sql).not.toMatch(/grant[^;]*(insert|update|delete)[^;]*\bto\b[^;]*\b(anon|authenticated)\b/i)
})

it("se puede correr dos veces, no toca otras tablas ni guarda datos personales", () => {
  expect(sql).toMatch(/create table if not exists/)
  expect(sql).not.toMatch(/\b(update|insert into|delete from|drop|truncate)\s+(table\s+)?public\./i)
  expect(sql.match(/alter table (\S+)/g)).toEqual(["alter table public.circuito_zone_tie_choices"])
  expect(sql).not.toMatch(/\b(phone|dni|mail|display_name)\b/i)
})
