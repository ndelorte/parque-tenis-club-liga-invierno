import type { MetadataRoute } from "next"
import { CLUB } from "@/lib/site"

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: CLUB.name,
    short_name: CLUB.shortName,
    description: CLUB.description,
    start_url: "/",
    display: "standalone",
    background_color: "#f4f6f2",
    theme_color: "#0e1a13",
    lang: "es-AR",
    icons: [
      { src: "/icon.png", sizes: "192x192", type: "image/png" },
      // Falta generar: sips -z 512 512 public/images/LOGO.png --out public/icon-512.png
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  }
}
