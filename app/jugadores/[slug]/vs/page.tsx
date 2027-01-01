import type { Metadata } from "next"
import { notFound, permanentRedirect, redirect } from "next/navigation"
import { PaginaBuscarRival } from "@/components/circuito/pagina-buscar-rival"
import "@/components/circuito/torneo.css"
import "@/components/circuito/inscripcion.css"
import "@/components/circuito/perfil.css"
import { getComparableProfiles } from "@/lib/data/players/directory"
import { findPlayer } from "@/lib/data/players/profile"
import { profilesEnabled } from "@/lib/players/profiles/enabled"
import { parseRivalQuery, searchRivals } from "@/lib/players/profiles/headToHead"
import { headToHeadPath, rivalSearchPath } from "@/lib/players/profiles/links"

// Resuelve el buscador del cara a cara: con una sola coincidencia va directo; si no, muestra la
// lista para elegir. Busca el servidor: al navegador solo llegan el nombre y la dirección de los encontrados.

interface Props {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ rival?: string | string[] }>
}

export function generateMetadata(): Metadata {
  return { title: `${profilesEnabled() ? "Comparar jugadores" : "Jugadores"} | Parque Tenis Club`, robots: { index: false } }
}

export default async function BuscarRivalPage({ params, searchParams }: Props) {
  if (!profilesEnabled()) notFound()
  const [{ slug }, { rival }] = await Promise.all([params, searchParams])
  const query = parseRivalQuery(rival)
  const found = await findPlayer(slug)
  if (!found) notFound()
  const { player } = found
  if (found.redirected) permanentRedirect(rivalSearchPath(player.slug, query))

  const result = query ? searchRivals(await getComparableProfiles(player.id), query) : null
  if (result?.found.length === 1) redirect(headToHeadPath(player.slug, result.found[0].slug))
  return <PaginaBuscarRival player={{ slug: player.slug, name: player.display_name }} query={query} result={result} />
}
