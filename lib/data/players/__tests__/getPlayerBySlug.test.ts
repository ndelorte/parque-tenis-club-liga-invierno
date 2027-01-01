import { beforeEach, describe, expect, it, vi } from "vitest"

type Row = Record<string, unknown>
type DbError = { code: string; message: string }
const db: Record<string, Row[]> = {}
const errors: Record<string, DbError> = {}

function table(name: string) {
  const filters: Array<(r: Row) => boolean> = []
  const q = {
    select: () => q,
    eq: (k: string, v: unknown) => (filters.push((r) => r[k] === v), q),
    maybeSingle: async () =>
      errors[name]
        ? { data: null, error: errors[name] }
        : { data: (db[name] ?? []).find((r) => filters.every((f) => f(r))) ?? null, error: null },
  }
  return q
}

vi.mock("@/lib/supabase/public", () => ({ createPublicClient: () => ({ from: table }) }))

import { getPlayerBySlug } from ".."

beforeEach(() => {
  db.players = [
    { id: "keep", slug: "perez-juan", display_name: "Pérez Juan", active: true },
    { id: "drop", slug: "juan-perez", display_name: "Juan Pérez", active: false },
  ]
  db.player_redirects = [{ old_player_id: "drop", new_player_id: "keep", old_slug: "juan-perez" }]
  for (const key of Object.keys(errors)) delete errors[key]
})

describe("getPlayerBySlug", () => {
  it("devuelve el jugador de ese slug", async () => {
    await expect(getPlayerBySlug("perez-juan")).resolves.toMatchObject({ player: { id: "keep" }, redirected: false })
  })

  it("el slug de una ficha unida devuelve la vigente e informa la redirección", async () => {
    await expect(getPlayerBySlug("juan-perez")).resolves.toMatchObject({
      player: { id: "keep", slug: "perez-juan" },
      redirected: true,
    })
  })

  it("slug desconocido: null", async () => {
    await expect(getPlayerBySlug("nadie")).resolves.toBeNull()
  })

  it("sin la tabla de redirecciones resuelve por players.slug", async () => {
    errors.player_redirects = { code: "PGRST205", message: "no table" }
    await expect(getPlayerBySlug("perez-juan")).resolves.toMatchObject({ player: { id: "keep" }, redirected: false })
  })

  it("sin la migración 024: null, sin lanzar", async () => {
    errors.player_redirects = { code: "PGRST205", message: "no table" }
    errors.players = { code: "42703", message: "column players.slug does not exist" }
    await expect(getPlayerBySlug("perez-juan")).resolves.toBeNull()
  })

  it.each(["players", "player_redirects"])("si falla la lectura de %s, lanza: no es que no exista", async (name) => {
    errors[name] = { code: "57014", message: "timeout" }
    await expect(getPlayerBySlug("perez-juan")).rejects.toThrow("57014")
  })
})
