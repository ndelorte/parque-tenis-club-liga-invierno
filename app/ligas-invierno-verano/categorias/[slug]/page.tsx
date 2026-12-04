import { redirect } from "next/navigation"
import { getActiveTournament } from "@/lib/data/tournaments"
import { LIGAS_BASE, boardCategoryHref, categoryHref } from "@/lib/tournament/seasonRoutes"

interface Props {
  params: Promise<{ slug: string }>
}

// Ruta vieja (sin temporada). Redirige a la edición activa — Sprint L2.
export default async function CategoriaRedirectPage({ params }: Props) {
  const { slug } = await params
  const tournament = await getActiveTournament()
  if (!tournament) redirect(LIGAS_BASE)
  redirect(tournament.status === "finished" ? categoryHref(tournament.slug, slug) : boardCategoryHref(tournament.slug, slug))
}
