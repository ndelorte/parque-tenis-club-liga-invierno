import { readFileSync } from "node:fs"
import path from "node:path"
import { expect, it } from "vitest"

// Quién está fuera de una Carrera se lee con la clave pública (lo usa la página del
// Ranking) y no se puede escribir con ella. Las policies de escritura de todas las
// tablas las cuida rls-write-policies.test.ts.

const file = path.resolve(__dirname, "../migrations/031_circuito_panel_inscripciones.sql")
const sql = readFileSync(file, "utf8").replace(/--[^\n]*/g, "")
const TABLE = "public\\.circuito_race_exclusions"

it("circuito_race_exclusions: RLS activada, lectura pública y ninguna escritura pública", () => {
  expect(sql).toMatch(new RegExp(`alter table ${TABLE} enable row level security`))
  expect(sql).toMatch(new RegExp(`revoke all on table ${TABLE} from public, anon, authenticated`))
  expect(sql).toMatch(new RegExp(`grant select on table ${TABLE} to anon, authenticated`))
  expect(sql).not.toMatch(/grant[^;]*(insert|update|delete)[^;]*\bto\b[^;]*\b(anon|authenticated)\b/i)
})

it("no abre las tablas privadas de inscripciones ni guarda datos personales en la pública", () => {
  expect(sql).not.toMatch(/grant[^;]*circuito_registration/i)
  expect(sql.match(/create table[^;]*;/)![0]).not.toMatch(/name|phone|dni|mail/i)
})
