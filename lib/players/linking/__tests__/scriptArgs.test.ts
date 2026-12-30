import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "fs"
import { tmpdir } from "os"
import { join, resolve } from "path"
import { describe, expect, it } from "vitest"
import { applyWithRevert, scriptArgs, writeReport } from "../../../../scripts/lib/maintenance"

describe("scriptArgs", () => {
  it("acepta --flag=valor", () => {
    const { apply, out, path } = scriptArgs(["--file=/x/a=b.csv", "--out=/x/r.csv", "--apply"])
    expect({ apply, out, file: path("file") }).toEqual({ apply: true, out: resolve("/x/r.csv"), file: resolve("/x/a=b.csv") })
  })

  it("rechaza --apply con valor", () => {
    expect(() => scriptArgs(["--apply=true"])).toThrow(/no lleva valor/)
    expect(() => scriptArgs(["--apply", "true"])).toThrow(/no lleva valor/)
  })
})

describe("applyWithRevert", () => {
  it("deja en la reversión solo lo efectivamente actualizado", async () => {
    const dir = mkdtempSync(join(tmpdir(), "rev-"))
    const out = join(dir, "rev.csv")
    const toCsv = (rows: readonly { id: string }[]) => rows.map((r) => r.id).join(",")
    try {
      await applyWithRevert(out, [{ id: "1" }, { id: "2" }], toCsv, async () => ["2"])
      expect(readFileSync(out, "utf8")).toBe("2")
      await expect(applyWithRevert(out, [{ id: "3" }], toCsv, async () => [])).rejects.toThrow()
    } finally {
      rmSync(dir, { recursive: true })
    }
  })
})

describe("writeReport", () => {
  it("regenera un informe pero no pisa un archivo de reversión", () => {
    const dir = mkdtempSync(join(tmpdir(), "rep-"))
    const informe = join(dir, "sim.md")
    const reversion = join(dir, "rev.csv")
    try {
      writeReport(informe, "# uno")
      writeReport(informe, "# dos")
      expect(readFileSync(informe, "utf8")).toBe("# dos")
      writeFileSync(reversion, "match_id,is_walkover\nm,false\n")
      expect(() => writeReport(reversion, "# simulación")).toThrow(/no es un informe/)
      expect(readFileSync(reversion, "utf8")).toContain("match_id")
    } finally {
      rmSync(dir, { recursive: true })
    }
  })
})
