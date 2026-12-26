import { mkdtempSync, readFileSync, rmSync } from "fs"
import { tmpdir } from "os"
import { join } from "path"
import { describe, expect, it } from "vitest"
import { applyWithRevert, scriptArgs } from "../../../../scripts/lib/maintenance"

describe("scriptArgs", () => {
  it("acepta --flag=valor", () => {
    const { apply, out, path } = scriptArgs(["--file=/x/a=b.csv", "--out=/x/r.csv", "--apply"])
    expect({ apply, out, file: path("file") }).toEqual({ apply: true, out: "/x/r.csv", file: "/x/a=b.csv" })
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
