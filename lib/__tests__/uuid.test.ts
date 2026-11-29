import { describe, it, expect } from "vitest"
import { assertUuids, isUuid } from "../uuid"

const A = "3f2b8c1e-5d4a-4e6b-9c7d-1a2b3c4d5e6f"

describe("isUuid / assertUuids", () => {
  it("acepta uuid v4", () => {
    expect(isUuid(A)).toBe(true)
    expect(() => assertUuids("x", A, A.toUpperCase())).not.toThrow()
  })
  it("rechaza lo que podría alterar un filtro .or()", () => {
    for (const bad of ["", "abc", `${A},player_id.neq.${A}`, `${A})`, `(${A})`, "null", ` ${A}`]) {
      expect(isUuid(bad), bad).toBe(false)
      expect(() => assertUuids("x", A, bad)).toThrow("x: id inválido")
    }
  })
})
