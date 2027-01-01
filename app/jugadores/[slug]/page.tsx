import type { Metadata } from "next"
import { notFound, permanentRedirect } from "next/navigation"
import { PaginaJugador } from "@/components/circuito/pagina-jugador"
import "@/components/circuito/torneo.css"
import "@/components/circuito/inscripcion.css"
import "@/components/circuito/perfil.css"
import { getProfileDirectory } from "@/lib/data/players/directory"
import { findPlayer, getCachedPlayerHistory, getRankingPlaces } from "@/lib/data/players/profile"
import { getProfileVisibility } from "@/lib/data/players/visibility"
import { getArgentinaYear } from "@/lib/dates/argentina"
import { profilesEnabled } from "@/lib/players/profiles/enabled"
import { rivalSearchPath } from "@/lib/players/profiles/links"
import {
  bestRankingPlace,
  matchGroups,
  parseProfileFilter,
  playedCategories,
  profileFilters,
  profileHref,
  recordRows,
  rivalRows,
  titlesSection,
  type ProfileParams,
} from "@/lib/players/profiles/view"
import { pageMetadata } from "@/lib/seo/metadata"

// Se arma en cada visita porque lee la URL (?mod y ?comp), con el historial y el Ranking en cache.
// Qué oculta el jugador se lee siempre: tiene efecto en el momento. Solo lee.

interface Props {
  params: Promise<{ slug: string }>
  searchParams: Promise<ProfileParams>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = profilesEnabled() ? await findPlayer((await params).slug) : null
  if (!found) return { title: "Jugadores | Parque Tenis Club", robots: { index: false } }
  const name = found.player.display_name
  return pageMetadata({
    title: `${name} — Jugadores | Parque Tenis Club`,
    description: `Historial de partidos y rivales de ${name} en el Circuito, los Master, la Liga e Interparque.`,
  })
}

export default async function JugadorPage({ params, searchParams }: Props) {
  if (!profilesEnabled()) notFound()
  const [{ slug }, query] = await Promise.all([params, searchParams])
  const filter = parseProfileFilter(query)
  const found = await findPlayer(slug)
  if (!found) notFound()
  const { player } = found
  // La ficha se unió con otra: lleva a la vigente, con los mismos filtros.
  if (found.redirected) permanentRedirect(profileHref(player.slug, filter))

  const [history, visible, places, names] = await Promise.all([
    getCachedPlayerHistory(player.id),
    getProfileVisibility(player.id),
    getRankingPlaces(player.id),
    getProfileDirectory(),
  ])
  const directory = names ?? new Map()

  return (
    <PaginaJugador
      name={player.display_name}
      categories={playedCategories(history)}
      ranking={bestRankingPlace(places, getArgentinaYear())}
      record={visible.record ? recordRows(history.partidos) : null}
      titles={visible.titles ? titlesSection(history) : null}
      rivals={rivalRows(history.partidos, player, directory)}
      rivalSearch={rivalSearchPath(player.slug)}
      filters={profileFilters(player.slug, filter)}
      history={matchGroups(history.partidos, player, filter, directory)}
    />
  )
}
