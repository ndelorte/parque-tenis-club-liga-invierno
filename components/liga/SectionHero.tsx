import Image from "next/image"
import Link from "next/link"
import { SeasonAtmosphere } from "@/components/liga/SeasonAtmosphere"
import { getSeasonTheme } from "@/components/liga/season-theme"
import { formatTournamentTitle } from "@/lib/tournament/formatTournamentTitle"
import type { Tournament } from "@/lib/tournament/types"
import { getRegistrationAvailability } from "@/lib/liga/registration/availability"
import { editionChip } from "@/lib/liga/editionChip"
import type { EditionStage } from "@/lib/liga/editionStage"

// `stage`: la etapa de la edición si la página ya la calculó (con las series
// leídas); sin ella, una edición activa figura "En juego".
export function SectionHero({ tournament, stage }: { tournament: Tournament; stage?: EditionStage }) {
  const theme = getSeasonTheme(tournament)
  const chip = editionChip(tournament, getRegistrationAvailability(tournament).open, stage)
  return (
    <header className="liga-section-hero" data-identity={theme.identity}>
      <div className="liga-hero-grid liga-container">
        <div className="liga-hero-copy">
          <Link className="liga-back-link" href="/ligas-invierno-verano">← Todas las ediciones</Link>
          <div className="liga-hero-kicker-row">
            {theme.logo && <span className="liga-logo-disc liga-hero-logo"><Image src={theme.logo} alt={theme.logoAlt} width={88} height={88} priority /></span>}
            <span className="liga-hero-kicker">{theme.label}</span>
          </div>
          <h1>{formatTournamentTitle(tournament)}</h1>
          <div className="liga-hero-meta"><span className={`liga-status liga-status-${chip.tone}`}>{chip.label}</span>{tournament.description && <p>{tournament.description}</p>}</div>
        </div>
        <SeasonAtmosphere decoration={theme.decoration} animated={tournament.status !== "finished"} />
      </div>
    </header>
  )
}
