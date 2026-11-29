import { describe, expect, it } from "vitest"
import {
  MAX_IMAGE_BYTES,
  SERVER_ACTION_BODY_LIMIT_BYTES,
  imageFileProblem,
  splitUploadableImages,
  summarizeUploads,
  uploadProgressLabel,
} from "../imageUpload"

const img = (name: string, size: number, type = "image/jpeg") => ({ name, size, type })

describe("límite de imagen", () => {
  it("deja margen para el multipart bajo el tope del pedido (4 MB)", () => {
    expect(SERVER_ACTION_BODY_LIMIT_BYTES - MAX_IMAGE_BYTES).toBeGreaterThanOrEqual(256 * 1024)
  })
})

describe("imageFileProblem", () => {
  it("acepta una imagen dentro del máximo, incluso justo en el máximo", () => {
    expect(imageFileProblem(img("a.jpg", 2_000_000))).toBeNull()
    expect(imageFileProblem(img("a.jpg", MAX_IMAGE_BYTES))).toBeNull()
  })
  it("rechaza una que pasa el máximo, con el tamaño y el tope en el mensaje", () => {
    const problem = imageFileProblem(img("a.jpg", 4_500_000))
    expect(problem).toMatch(/4,3 MB/)
    expect(problem).toMatch(/3,5 MB/)
  })
  it("rechaza tipos que no son PNG, JPG o WebP y archivos vacíos", () => {
    expect(imageFileProblem(img("a.gif", 1000, "image/gif"))).toMatch(/PNG, JPG o WebP/)
    expect(imageFileProblem(img("a.jpg", 0))).toMatch(/vacío/)
  })
})

describe("splitUploadableImages", () => {
  it("separa las que pasan de las que no, conservando el orden", () => {
    const files = [img("ok1.jpg", 1000), img("grande.jpg", 5_000_000), img("ok2.png", 2000, "image/png"), img("x.gif", 10, "image/gif")]
    const { accepted, rejected } = splitUploadableImages(files)
    expect(accepted.map((f) => f.name)).toEqual(["ok1.jpg", "ok2.png"])
    expect(rejected.map((r) => r.name)).toEqual(["grande.jpg", "x.gif"])
  })
  it("tres fotos de 2 MB pasan el chequeo individual (se mandan de a una)", () => {
    const { accepted } = splitUploadableImages([1, 2, 3].map((i) => img(`f${i}.jpg`, 2 * 1024 * 1024)))
    expect(accepted).toHaveLength(3)
  })
})

describe("textos de la subida", () => {
  it("progreso", () => {
    expect(uploadProgressLabel(2, 5)).toBe("Subiendo 2 de 5")
  })
  it("sin fallas no hay resumen", () => {
    expect(summarizeUploads([{ name: "a.jpg" }, { name: "b.jpg" }])).toBeNull()
  })
  it("con fallas dice cuántas subieron y cuáles fallaron y por qué", () => {
    const text = summarizeUploads([{ name: "a.jpg" }, { name: "b.jpg", error: "pesa demasiado" }, { name: "c.jpg", error: "sin conexión" }])
    expect(text).toContain("Se subieron 1 de 3")
    expect(text).toContain("b.jpg: pesa demasiado")
    expect(text).toContain("c.jpg: sin conexión")
  })
  it("si falló todo lo dice", () => {
    expect(summarizeUploads([{ name: "a.jpg", error: "x" }])).toMatch(/No se subió ninguna/)
  })
})
