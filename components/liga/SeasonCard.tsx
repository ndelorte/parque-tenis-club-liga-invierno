import Link from "next/link"
import { ArrowUpRight } from "lucide-react"
import { getSeasonTheme } from "@/components/liga/season-theme"
import { seasonHref } from "@/lib/tournament/seasonRoutes"
import { formatTournamentTitle } from "@/lib/tournament/formatTournamentTitle"
import type { Tournament } from "@/lib/tournament/types"
import { getRegistrationAvailability } from "@/lib/liga/registration/availability"

const STATUS_LABEL = {
  active: "En juego",
  upcoming: "Próxima",
  finished: "Finalizada",
} satisfies Record<Tournament["status"], string>

export function SeasonCard({
  tournament,
  championsSummary,
}: {
  tournament: Tournament
  championsSummary?: string | null
}) {
  const theme = getSeasonTheme(tournament)
  const featured = tournament.status !== "finished"
  // Con la inscripción abierta la edición todavía no está "en juego": el chip y el
  // CTA tienen que llevar a inscribirse (UXP-06).
  const registrationOpen = getRegistrationAvailability(tournament).open
  const statusClass = registrationOpen ? "upcoming" : tournament.status
  const statusLabel = registrationOpen ? "Inscripción abierta" : STATUS_LABEL[tournament.status]
  const goLabel = registrationOpen
    ? "Inscribí tu equipo"
    : tournament.status === "active" ? "Ver tabla y fixture" : tournament.status === "upcoming" ? "Ver edición" : "Ver podio"

  return (
    <li className={`liga-timeline-item${featured ? " liga-timeline-item-featured" : ""}`} data-identity={theme.identity}>
      <span className="liga-timeline-dot" aria-hidden="true" />
      <Link href={seasonHref(tournament.slug)} className="liga-season-link">
        <span className="liga-season-name">
          {formatTournamentTitle(tournament)}
          <span className={`liga-status liga-status-${statusClass}`}>{statusLabel}</span>
        </span>
        {tournament.description && <span className="liga-season-description">{tournament.description}</span>}
        {!featured && championsSummary && <span className="liga-season-description">{championsSummary}</span>}
        <span className="liga-season-go">{goLabel}<ArrowUpRight aria-hidden="true" size={16} /></span>
      </Link>
    </li>
  )
}
