import type { MetadataRoute } from "next"
import { CLUB } from "@/lib/site"
import { americanoHref, hasOwnPage } from "@/lib/circuito/americanoPages"
import { AMERICANOS_PATH, MASTER_PATH } from "@/lib/circuito/navigation"
import { getAllTournaments } from "@/lib/data/tournaments"
import { getAmericanosOrNone } from "@/lib/data/circuito/americanos"
import { getCircuitoEditions } from "@/lib/data/circuito/editions"
import { getInterparqueEditions } from "@/lib/data/interparque"
import { getMmEditions } from "@/lib/data/mid-master"
import { getSitemapProfiles } from "@/lib/data/players/directory"
import { profilePath } from "@/lib/players/profiles/links"

export const revalidate = 3600

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [tournaments, circuito, interparque, especiales, americanos, profiles] = await Promise.all([
    getAllTournaments(),
    getCircuitoEditions(),
    getInterparqueEditions(),
    getMmEditions(),
    getAmericanosOrNone(),
    getSitemapProfiles(),
  ])
  const url = (path: string) => `${CLUB.url}${path}`

  return [
    { url: url("/"), changeFrequency: "weekly", priority: 1 },
    { url: url("/ligas-invierno-verano"), changeFrequency: "daily", priority: 0.9 },
    { url: url("/ligas-invierno-verano/reglamento"), changeFrequency: "monthly", priority: 0.5 },
    ...tournaments
      .filter((t) => t.status !== "upcoming" || t.registration_open)
      .map((t) => ({ url: url(`/ligas-invierno-verano/${t.slug}`), changeFrequency: "daily" as const, priority: 0.8 })),
    { url: url("/circuito-del-parque"), changeFrequency: "daily", priority: 0.9 },
    { url: url("/circuito-del-parque/torneos"), changeFrequency: "daily", priority: 0.8 },
    { url: url("/circuito-del-parque/ranking"), changeFrequency: "daily", priority: 0.8 },
    { url: url("/circuito-del-parque/reglamento"), changeFrequency: "monthly", priority: 0.5 },
    { url: url(AMERICANOS_PATH), changeFrequency: "daily", priority: 0.8 },
    ...americanos
      .filter(hasOwnPage)
      .map((a) => ({ url: url(americanoHref(a)), changeFrequency: "daily" as const, priority: 0.7 })),
    { url: url(MASTER_PATH), changeFrequency: "weekly", priority: 0.7 },
    ...circuito.map((e) => ({ url: url(`/circuito-del-parque/torneos/${e.slug}`), changeFrequency: "daily" as const, priority: 0.7 })),
    ...especiales
      .filter((e) => e.status !== "upcoming")
      .map((e) => ({ url: url(`/circuito-del-parque/especiales/${e.slug}`), changeFrequency: "daily" as const, priority: 0.7 })),
    { url: url("/interparque"), changeFrequency: "weekly", priority: 0.8 },
    ...interparque.map((e) => ({ url: url(`/interparque/${e.number}`), changeFrequency: "daily" as const, priority: 0.7 })),
    // Solo con los perfiles prendidos (J4). Ni los cara a cara ni su buscador van acá.
    ...profiles.map(({ slug }) => ({ url: url(profilePath(slug)), changeFrequency: "weekly" as const, priority: 0.5 })),
  ]
}
