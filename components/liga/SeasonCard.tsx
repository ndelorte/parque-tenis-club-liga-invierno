import Link from "next/link"
import { ArrowUpRight } from "lucide-react"
import { getSeasonTheme } from "@/components/liga/season-theme"
import { seasonHref } from "@/lib/tournament/seasonRoutes"
import { formatTournamentTitle } from "@/lib/tournament/formatTournamentTitle"
import type { Tournament } from "@/lib/tournament/types"
import { getRegistrationAvailability } from "@/lib/liga/registration/availability"
import { editionChip } from "@/lib/liga/editionChip"
import type { EditionStage } from "@/lib/liga/editionStage"

export function SeasonCard({
  tournament,
  championsSummary,
  stage,
}: {
  tournament: Tournament
  championsSummary?: string | null
  // Etapa de la edición, si el selector la calculó (ediciones activas).
  stage?: EditionStage
}) {
  const theme = getSeasonTheme(tournament)
  const featured = tournament.status !== "finished"
  // El cartel y el link salen de la etapa real: inscripción abierta, armando
  // los cuadros o en juego (UXP-06).
  const chip = editionChip(tournament, getRegistrationAvailability(tournament).open, stage)

  return (
    <li className={`liga-timeline-item${featured ? " liga-timeline-item-featured" : ""}`} data-identity={theme.identity}>
      <span className="liga-timeline-dot" aria-hidden="true" />
      <Link href={seasonHref(tournament.slug)} className="liga-season-link">
        <span className="liga-season-name">
          {formatTournamentTitle(tournament)}
          <span className={`liga-status liga-status-${chip.tone}`}>{chip.label}</span>
        </span>
        {tournament.description && <span className="liga-season-description">{tournament.description}</span>}
        {!featured && championsSummary && <span className="liga-season-description">{championsSummary}</span>}
        <span className="liga-season-go">{chip.cta}<ArrowUpRight aria-hidden="true" size={16} /></span>
      </Link>
    </li>
  )
}
