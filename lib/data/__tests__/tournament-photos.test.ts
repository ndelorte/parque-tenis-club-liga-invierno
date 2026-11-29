import { describe, expect, it, vi } from "vitest"

const upload = vi.fn()
vi.mock("@/lib/supabase/public", () => ({ createPublicClient: () => ({}) }))
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ storage: { from: () => ({ upload, remove: vi.fn() }) }, from: () => ({}) }),
}))

import { addPhoto, validatePhotoFile } from "../tournament-photos"

const png = [137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0]
const html = Array.from("<html><script>alert(1)</script>", (c) => c.charCodeAt(0))
const file = (bytes: number[], name: string, type: string) => new File([new Uint8Array(bytes)], name, { type })

describe("fotos de premiación: validación (SEC-10)", () => {
  it("acepta una imagen real", async () => {
    expect(await validatePhotoFile(file(png, "foto.png", "image/png"))).toBeNull()
  })

  it("rechaza un HTML aunque diga ser imagen, y no sube nada", async () => {
    upload.mockClear()
    const res = await addPhoto({ tournamentId: "t", categoryId: null, file: file(html, "x.html", "image/png") })
    expect(res.success).toBe(false)
    expect(res.error).toMatch(/no coincide/)
    expect(upload).not.toHaveBeenCalled()
  })

  it("rechaza SVG por tipo y no sube nada", async () => {
    upload.mockClear()
    const res = await addPhoto({ tournamentId: "t", categoryId: null, file: file(html, "x.svg", "image/svg+xml") })
    expect(res.success).toBe(false)
    expect(upload).not.toHaveBeenCalled()
  })

  it("la extensión sale del tipo validado, no del nombre", async () => {
    upload.mockClear()
    upload.mockResolvedValue({ error: { message: "stop" } }) // corta después de subir
    await addPhoto({ tournamentId: "t", categoryId: null, file: file(png, "foto.html", "image/png") })
    expect(upload).toHaveBeenCalledTimes(1)
    expect(upload.mock.calls[0][0]).toMatch(/^t\/[0-9a-f-]{36}\.png$/)
  })
})
