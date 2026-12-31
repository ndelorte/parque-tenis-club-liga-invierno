import { readFileSync } from "node:fs"
import path from "node:path"
import { expect, it } from "vitest"

// Migración 040: qué oculta cada jugador de su perfil. Acá no hay Postgres: se lee el SQL.

const sql = readFileSync(path.resolve(__dirname, "../migrations/040_perfil_visibilidad.sql"), "utf8")
  .replace(/--[^\n]*/g, "")
  .replace(/\s+/g, " ")

it("sin fila o recién creada se ve todo", () => {
  expect(sql).toContain("show_record boolean not null default true")
  expect(sql).toContain("show_titles boolean not null default true")
  expect(sql).not.toMatch(/insert into/i)
})

it("se lee con la clave pública y la escribe solo el servidor", () => {
  expect(sql).toContain("alter table public.player_profile_visibility enable row level security")
  expect(sql).toContain("revoke all on table public.player_profile_visibility from public, anon, authenticated")
  expect(sql.match(/grant [^;]*;/g)).toEqual([
    "grant select on table public.player_profile_visibility to anon, authenticated;",
    "grant select, insert, update, delete on table public.player_profile_visibility to service_role;",
  ])
  expect(sql.match(/create policy [^;]*;/g)).toEqual([
    'create policy "public_select_player_profile_visibility" on public.player_profile_visibility for select using (true);',
  ])
})

it("se puede correr dos veces y va en una transacción", () => {
  expect(sql.trim()).toMatch(/^begin;.*commit;$/)
  expect(sql).toContain("create table if not exists public.player_profile_visibility")
  expect(sql).toContain("if not exists ( select 1 from pg_policies")
})
