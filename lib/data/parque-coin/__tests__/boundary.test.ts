import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

// Saldo y movimientos son privados (X1, M12) y el libro no se edita (ADR-010).

const MODULE = "lib/data/parque-coin/index.ts"

const sources = ["app", "components", "lib", "scripts"].flatMap((dir) =>
  readdirSync(join(process.cwd(), dir), { recursive: true, encoding: "utf-8" })
    .map((file) => join(dir, file).replace(/\\/g, "/"))
    .filter((file) => /\.(tsx?|mjs|js)$/.test(file) && !file.includes("__tests__")),
)
const code = (file: string) => readFileSync(join(process.cwd(), file), "utf-8").replace(/^\s*(\/\/|\*|\/\*).*$/gm, "")
const using = (pattern: RegExp) => sources.filter((file) => pattern.test(code(file))).sort()

describe("Parque Coin: solo servidor", () => {
  it("un solo archivo toca las tablas, siempre con la service role", () => {
    expect(using(/parque_coin_/)).toEqual([MODULE, "lib/supabase/types.ts"])
    for (const file of sources.filter((f) => f.startsWith("lib/data/parque-coin/")))
      expect(code(file), file).not.toMatch(/createPublicClient|supabase\/(server|client|public)"/)
  })

  it("ese archivo no edita ni borra, y el canje entra solo por la función de la base", () => {
    expect(code(MODULE)).not.toMatch(/\.(update|delete)\(/)
    expect(code(MODULE).match(/\.(insert|upsert|rpc)\(/g)).toEqual([".insert(", ".upsert(", ".rpc("])
    expect(code(MODULE)).toContain("ignoreDuplicates: true")
  })

  // Cuando la 16.3 lo use, se suma la cuenta de cada jugador.
  it("nada fuera del panel y las actions importa la lectura del libro", () => {
    const allowed = /^app\/(actions|panel-circuito)\//
    const importers = using(/data\/parque-coin/)
    expect(importers.filter((file) => !allowed.test(file))).toEqual([])
    expect(importers.filter((file) => /^\s*["']use client["']/.test(code(file)))).toEqual([])
  })

  it("solo una action acredita: las páginas leen y no escriben", () => {
    const writes = /\b(creditCoins|creditCoinsLater|addCoinMovements|saveCoinStart|redeemCoins|adjustCoins|annulRedemption)\b/
    expect(using(writes).filter((file) => !/^(app\/actions|lib\/data\/parque-coin)\//.test(file))).toEqual([])
  })

  it("ninguna página ni componente público lo nombra", () => {
    const isPanel = (file: string) => /^(app\/panel-|app\/actions\/|components\/admin\/)/.test(file)
    const named = using(/parque[ -]?coin/i).filter((file) => /^(app|components)\//.test(file))
    expect(named.filter((file) => !isPanel(file))).toEqual([])
  })

  it("la lógica es pura", () => {
    const pure = sources.filter((file) => file.startsWith("lib/parque-coin/"))
    expect(pure).toHaveLength(5)
    for (const file of pure) expect(code(file), file).not.toMatch(/supabase|server-only|@\/lib\/data/)
  })
})
