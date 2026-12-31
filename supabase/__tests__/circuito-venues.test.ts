import { readFileSync } from "node:fs"
import path from "node:path"
import { expect, it } from "vitest"
import { DEFAULT_VENUE } from "@/lib/circuito/venues"

// Las sedes se leen con la clave pública y no se pueden escribir con ella.

const file = path.resolve(__dirname, "../migrations/034_sedes_y_sede_por_partido.sql")
const sql = readFileSync(file, "utf8").replace(/--[^\n]*/g, "")
const TABLE = "public\\.circuito_venues"

it("RLS activada, lectura pública y ninguna escritura pública", () => {
  expect(sql).toMatch(new RegExp(`alter table ${TABLE} enable row level security`))
  expect(sql).toMatch(new RegExp(`revoke all on table ${TABLE} from public, anon, authenticated`))
  expect(sql).toMatch(new RegExp(`grant select on table ${TABLE} to anon, authenticated`))
  expect(sql).not.toMatch(/grant[^;]*(insert|update|delete)[^;]*\bto\b[^;]*\b(anon|authenticated)\b/i)
  expect(sql.match(/create policy/g)).toHaveLength(1)
  expect(sql).toMatch(/for select using \(true\)/)
})

it("se puede correr dos veces y no cambia ningún partido", () => {
  expect(sql).toMatch(/create table if not exists/)
  expect(sql).toMatch(/on conflict \(id\) do nothing/)
  expect(sql.match(/add column if not exists venue_id text references public\.circuito_venues\(id\);/g)).toHaveLength(2)
  expect(sql).not.toMatch(/\b(update|delete from|drop|truncate)\s+(table\s+)?public\./i)
})

it("la sede por defecto es la misma que usa el sitio", () => {
  const { id, name, address, mapUrl } = DEFAULT_VENUE
  expect(sql).toContain(`('${id}', '${name}', '${address}', '${mapUrl}', 1)`)
  expect(sql).toContain("('ducilo', 'Ducilo', 'Calle 151 esquina 5, Berazategui', 'https://share.google/QLW68NQqXVd27UCn6', 2)")
})
