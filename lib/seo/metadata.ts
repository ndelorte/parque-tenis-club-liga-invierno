import type { Metadata } from "next"
import { CLUB } from "@/lib/site"

// Metadatos para compartir un link (WhatsApp, redes). Next combina los
// metadatos de layout y página de forma superficial: si una página define
// `openGraph`, reemplaza el del layout completo (nombre del sitio, idioma e
// imagen incluidos). Por eso las páginas que ponen su propio título usan
// `pageMetadata`, que repite todo y deja el título y la descripción de ESA
// página al compartir.

// Imagen por defecto del sitio: la sirve app/opengraph-image.tsx.
export const OG_IMAGE_PATH = "/opengraph-image"
export const OG_IMAGE_ALT = `${CLUB.name}: club de tenis en Quilmes`
const OG_IMAGE = { url: OG_IMAGE_PATH, width: 1200, height: 630, alt: OG_IMAGE_ALT }

type Social = Pick<Metadata, "openGraph" | "twitter">

// Lo común a todo el sitio (para el layout, sin imagen: la pone el archivo
// opengraph-image / twitter-image de app/).
export function siteSocialBase(title: string, description: string): Social {
  return {
    openGraph: { type: "website", siteName: CLUB.name, locale: "es_AR", title, description },
    twitter: { card: "summary_large_image", title, description },
  }
}

// Título, descripción y versión para compartir de una página, con la imagen
// del sitio. Sin cambiar el título que se ve en la pestaña.
export function pageMetadata({ title, description }: { title: string; description: string }): Metadata {
  return {
    title,
    description,
    openGraph: { type: "website", siteName: CLUB.name, locale: "es_AR", title, description, images: [OG_IMAGE] },
    twitter: { card: "summary_large_image", title, description, images: [OG_IMAGE.url] },
  }
}
