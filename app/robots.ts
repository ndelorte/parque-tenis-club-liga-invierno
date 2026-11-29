import type { MetadataRoute } from "next"
import { CLUB } from "@/lib/site"

// Los paneles (/panel-liga, /panel-circuito, /panel-interparque, login incluido) se excluyen con
// `robots: { index: false }` en sus layouts, no con Disallow: un bot que no puede leer la página
// no ve el noindex.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/"] }],
    sitemap: `${CLUB.url}/sitemap.xml`,
  }
}
