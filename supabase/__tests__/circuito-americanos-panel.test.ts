import { readFileSync } from "node:fs"
import path from "node:path"
import { expect, it } from "vitest"
import { WINNER_TEAM_MAX } from "@/lib/circuito/americanos"

// Migración 036: fichas de una inscripción a un americano y ganador del Aniversario. Que las
// inscripciones sigan privadas lo cuida circuito-registrations-private.test.ts.

const file = path.resolve(__dirname, "../migrations/036_circuito_americanos_panel.sql")
const sql = readFileSync(file, "utf8").replace(/--[^\n]*/g, "").replace(/\s+/g, " ")

it("las fichas apuntan a jugadores, solo en inscripciones a americanos y en orden", () => {
  expect(sql).toContain("add column if not exists player_id uuid references public.players(id);")
  expect(sql).toContain("add column if not exists player_2_id uuid references public.players(id);")
  expect(sql).toContain("check (americano_category_id is not null or num_nonnulls(player_id, player_2_id) = 0)")
  expect(sql).toContain("check (player_2_id is null or (player_id is not null and player_id <> player_2_id))")
})

it("el equipo ganador es un texto corto y solo del Aniversario", () => {
  expect(sql).toContain("add column if not exists winner_team text;")
  expect(sql).toContain(`check (winner_team is null or (kind = 'aniversario' and char_length(btrim(winner_team)) between 1 and ${WINNER_TEAM_MAX}))`)
})

it("no toca permisos ni policies, corre en una transacción y se puede repetir", () => {
  expect(sql).not.toMatch(/\b(grant|revoke|create policy|drop|truncate|delete from|insert into|update public)\b/i)
  expect(sql.trim()).toMatch(/^begin;.*commit;$/)
  expect(sql).not.toMatch(/create (unique )?index (?!if not exists)/)
  expect(sql).not.toMatch(/add column (?!if not exists)/)
  expect(sql.match(/add constraint/g)).toHaveLength(sql.match(/if not exists \(select 1 from pg_constraint/g)!.length)
})
