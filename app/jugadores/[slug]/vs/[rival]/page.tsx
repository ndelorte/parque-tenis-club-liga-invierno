import type { Metadata } from "next"
import { notFound, permanentRedirect } from "next/navigation"
import { PaginaCaraACara } from "@/components/circuito/pagina-cara-a-cara"
import "@/components/circuito/torneo.css"
import "@/components/circuito/inscripcion.css"
import "@/components/circuito/perfil.css"
import { getProfileDirectory } from "@/lib/data/players/directory"
import { findPlayer, getCachedPlayerHistory } from "@/lib/data/players/profile"
import { caraACara } from "@/lib/players/history/stats"
import { profilesEnabled } from "@/lib/players/profiles/enabled"
import { canonicalHeadToHead, headToHead } from "@/lib/players/profiles/headToHead"
import { headToHeadPath, profilePath, rivalSearchPath } from "@/lib/players/profiles/links"
import { pageMetadata } from "@/lib/seo/metadata"

// Cara a cara, visto desde el primer jugador. Solo lee, y alcanza con su historial, que está en
// cache. Es público siempre: no depende de lo que cada uno oculte de su perfil (D9).

interface Props {
  params: Promise<{ slug: string; rival: string }>
}

async function findPair(params: Props["params"]) {
  const { slug, rival } = await params
  const [first, second] = await Promise.all([findPlayer(slug), findPlayer(rival)])
  return first && second && { player: first.player, rival: second.player, redirected: first.redirected || second.redirected }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const pair = profilesEnabled() ? await findPair(params) : null
  if (!pair) return { title: "Jugadores | Parque Tenis Club", robots: { index: false } }
  const names = [pair.player.display_name, pair.rival.display_name]
  const { partidos } = caraACara((await getCachedPlayerHistory(pair.player.id)).partidos, pair.rival.id)
  return {
    ...pageMetadata({
      title: `${names.join(" vs ")} — Cara a cara | Parque Tenis Club`,
      description: `Todos los cruces entre ${names.join(" y ")} en el Circuito, los Master, la Liga e Interparque.`,
    }),
    alternates: { canonical: canonicalHeadToHead(pair.player.slug, pair.rival.slug) },
    // Un "Primer cruce" no tiene nada para buscar, y hay uno por cada par de jugadores (OQ-91).
    ...(partidos.length === 0 && { robots: { index: false } }),
  }
}

export default async function CaraACaraPage({ params }: Props) {
  if (!profilesEnabled()) notFound()
  const pair = await findPair(params)
  if (!pair) notFound()
  const { player, rival } = pair
  if (player.id === rival.id) permanentRedirect(profilePath(player.slug))
  // Una de las fichas se unió con otra: lleva a las vigentes.
  if (pair.redirected) permanentRedirect(headToHeadPath(player.slug, rival.slug))

  const [history, names] = await Promise.all([getCachedPlayerHistory(player.id), getProfileDirectory()])
  return (
    <PaginaCaraACara
      player={{ slug: player.slug, name: player.display_name }}
      rival={{ slug: rival.slug, name: rival.display_name }}
      rivalSearch={rivalSearchPath(player.slug)}
      {...headToHead(history.partidos, player, rival, names ?? new Map())}
    />
  )
}
