import { readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const fuentes = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? (e.name === "__tests__" ? [] : fuentes(join(dir, e.name))) : [join(dir, e.name)],
  )

const lectura = readFileSync("lib/data/players/history.ts", "utf8")
const codigo = (s: string) => s.replace(/^\s*\/\/.*$/gm, "")

describe("R10: historial de solo lectura y sin datos privados", () => {
  it("no usa el cliente admin, no escribe y no lee datos privados ni inscripciones", () => {
    const s = codigo(lectura)
    expect(s).not.toMatch(/supabase\/admin|createAdminClient/)
    expect(s).not.toMatch(/\.(insert|update|upsert|delete|rpc)\(/)
    expect(s).not.toMatch(/player_private|registration|\bdni\b|phone|email|captain|birth|select\("\*"\)/)
  })

  it("adaptadores y cálculos son puros", () => {
    for (const file of fuentes("lib/players/history")) {
      expect(codigo(readFileSync(file, "utf8")), file).not.toMatch(/supabase|server-only|@\/lib\/data/)
    }
  })
})
