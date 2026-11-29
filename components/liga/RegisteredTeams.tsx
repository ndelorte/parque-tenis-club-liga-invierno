import Link from "next/link"
import { teamHref } from "@/lib/tournament/seasonRoutes"

// Equipos inscriptos por categoría, para la etapa "inscripción cerrada, cuadros
// sin sortear": todavía no hay tabla ni fixture, pero ya se ve quién juega y
// cada equipo enlaza a su página (plantel y palmarés). Solo nombres: nunca
// datos privados de los jugadores.
export interface RegisteredTeamsGroup {
  categoryName: string
  categorySlug: string
  teams: { name: string; slug: string }[]
}

export function RegisteredTeams({
  seasonSlug,
  groups,
  title = "Equipos inscriptos",
}: {
  seasonSlug: string
  groups: RegisteredTeamsGroup[]
  // Con la edición ya en juego se usa para las categorías que todavía no tienen fixture.
  title?: string
}) {
  const withTeams = groups.filter((g) => g.teams.length > 0)
  if (withTeams.length === 0) return null
  const total = withTeams.reduce((sum, g) => sum + g.teams.length, 0)

  return (
    <section aria-labelledby="liga-inscriptos-title" className="grid gap-5">
      <div className="grid gap-1">
        <h2 id="liga-inscriptos-title">{title}</h2>
        <p className="text-sm text-muted-foreground">
          {total} {total === 1 ? "equipo" : "equipos"} en {withTeams.length}{" "}
          {withTeams.length === 1 ? "categoría" : "categorías"}. Tocá un equipo para ver su plantel.
        </p>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        {withTeams.map((group) => (
          <section key={group.categorySlug} aria-labelledby={`inscriptos-${group.categorySlug}`} className="min-w-0">
            <h3
              id={`inscriptos-${group.categorySlug}`}
              className="flex items-baseline justify-between gap-3 border-b-2 border-border pb-2 font-heading text-xl font-bold uppercase text-foreground"
            >
              {group.categoryName}{" "}
              <span className="text-sm font-semibold normal-case tabular-nums text-muted-foreground">
                {group.teams.length} {group.teams.length === 1 ? "equipo" : "equipos"}
              </span>
            </h3>
            <ul className="divide-y divide-border">
              {group.teams.map((team) => (
                <li key={team.slug}>
                  <Link
                    href={teamHref(seasonSlug, group.categorySlug, team.slug)}
                    className="flex min-h-11 items-center justify-between gap-3 py-2 font-semibold text-foreground hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    <span className="min-w-0 text-pretty">{team.name}</span>
                    <span aria-hidden="true" className="text-muted-foreground">→</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </section>
  )
}
