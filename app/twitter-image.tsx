import { renderSiteOgImage } from "@/components/seo/site-og-image"

// Misma imagen para las tarjetas de X/Twitter (no usa la de Open Graph por su cuenta).
// alt y size van como valores literales: Next los lee de este archivo al armar las etiquetas.
export const alt = "Parque Tenis Club: club de tenis en Quilmes"
export const size = { width: 1200, height: 630 }
export const contentType = "image/png"

export default function Image() {
  return renderSiteOgImage()
}
