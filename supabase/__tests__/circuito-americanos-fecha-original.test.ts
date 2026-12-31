import { readFileSync } from "node:fs"
import path from "node:path"
import { expect, it } from "vitest"
import { AMERICANOS_CALENDAR_2027 } from "@/lib/circuito/calendar2027"

// Migración 037: de qué fecha del calendario viene cada americano.

const file = path.resolve(__dirname, "../migrations/037_circuito_americanos_fecha_original.sql")
const source = readFileSync(file, "utf8")
const sql = source.replace(/--[^\n]*/g, "").replace(/\s+/g, " ")
const pairs = (text: string) => [...text.matchAll(/'(\d{4}-\d{2}-\d{2})', '(\w+)'/g)].map(([, date, kind]) => ({ date, kind }))

it("agrega una columna opcional y no deja dos en la misma fecha del calendario y modalidad", () => {
  expect(sql).toContain("add column if not exists calendar_date date;")
  expect(sql).toContain("create unique index if not exists circuito_americanos_calendar_unique on public.circuito_americanos (calendar_date, kind);")
})

it("completa solo los que están en una fecha del calendario que nadie ocupa, con el calendario del código", () => {
  expect(pairs(sql)).toEqual(AMERICANOS_CALENDAR_2027)
  expect(pairs(source.split("begin;")[0])).toEqual(AMERICANOS_CALENDAR_2027) // la verificación
  expect(sql).toContain("set calendar_date = a.date from")
  expect(sql).toContain("where a.calendar_date is null and a.date = c.date and a.kind = c.kind and not exists (")
  expect(sql.match(/\bupdate\b/g)).toHaveLength(1)
})

it("no toca permisos ni policies, corre en una transacción y se puede repetir", () => {
  expect(sql).not.toMatch(/\b(grant|revoke|policy|row level security|drop|truncate|delete from|insert into)\b/i)
  expect(sql.trim()).toMatch(/^begin;.*commit;$/)
})
