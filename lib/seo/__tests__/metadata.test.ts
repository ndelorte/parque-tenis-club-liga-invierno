import { describe, expect, it } from "vitest"
import { OG_IMAGE_PATH, pageMetadata, siteSocialBase } from "../metadata"

describe("pageMetadata", () => {
  const meta = pageMetadata({ title: "Caballeros A | Liga Verano 2026/27 | Parque Tenis Club", description: "Tabla y fixture." })

  it("mantiene título y descripción de la página y los repite al compartir", () => {
    expect(meta.title).toBe("Caballeros A | Liga Verano 2026/27 | Parque Tenis Club")
    expect(meta.description).toBe("Tabla y fixture.")
    expect(meta.openGraph).toMatchObject({ title: meta.title, description: meta.description })
    expect(meta.twitter).toMatchObject({ title: meta.title, description: meta.description })
  })

  it("repite lo del sitio que el openGraph de la página reemplaza del layout", () => {
    expect(meta.openGraph).toMatchObject({ type: "website", siteName: "Parque Tenis Club", locale: "es_AR" })
  })

  it("incluye la imagen del sitio en Open Graph y en la tarjeta grande de Twitter", () => {
    expect(meta.openGraph).toMatchObject({ images: [{ url: OG_IMAGE_PATH, width: 1200, height: 630 }] })
    expect(meta.twitter).toMatchObject({ card: "summary_large_image", images: [OG_IMAGE_PATH] })
  })
})

describe("siteSocialBase", () => {
  it("es el valor por defecto del layout: nombre del sitio, idioma y tarjeta grande", () => {
    const base = siteSocialBase("Parque Tenis Club", "Club de tenis")
    expect(base.openGraph).toMatchObject({ siteName: "Parque Tenis Club", locale: "es_AR", type: "website", title: "Parque Tenis Club" })
    expect(base.twitter).toMatchObject({ card: "summary_large_image" })
  })
})
