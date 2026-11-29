import { renderSiteOgImage } from "@/components/seo/site-og-image"

// Imagen por defecto al compartir cualquier link del sitio. Las páginas que
// definen su propio `openGraph` (lib/seo/metadata.ts) la vuelven a incluir.
// alt y size van como valores literales: Next los lee de este archivo al armar las etiquetas.
export const alt = "Parque Tenis Club: club de tenis en Quilmes"
export const size = { width: 1200, height: 630 }
export const contentType = "image/png"

export default function Image() {
  return renderSiteOgImage()
}
