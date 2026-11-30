import Link from "next/link"
import { ChevronRight } from "lucide-react"
import { teamHref } from "@/lib/tournament/seasonRoutes"
import { groupByBranch } from "@/lib/liga/teamListing"

// Equipos inscriptos, agrupados por rama (Damas, Caballeros, Mixto) y, dentro de
// cada una, un panel por categoría con sus equipos en mosaico. Se usa con la
// inscripción cerrada y los cuadros sin sortear, y para las categorías que
// todavía no tienen fixture con la liga ya en juego. Cada equipo enlaza a su
// página (plantel y palmarés). Solo nombres: nunca datos privados.
export interface RegisteredTeamsGroup {
  categoryName: string
  categorySlug: string
  teams: { name: string; slug: string }[]
}

const teamCount = (n: number) => `${n} ${n === 1 ? "equipo" : "equipos"}`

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
  const branches = groupByBranch(withTeams)

  return (
    <section aria-labelledby="liga-inscriptos-title" className="grid gap-7">
      <div className="grid gap-1">
        <h2 id="liga-inscriptos-title">{title}</h2>
        <p className="text-sm text-muted-foreground">
          {teamCount(total)} en {withTeams.length} {withTeams.length === 1 ? "categoría" : "categorías"}. Tocá un equipo
          para ver su plantel.
        </p>
      </div>

      {branches.map(({ branch, groups: branchGroups }) => {
        const branchTotal = branchGroups.reduce((sum, g) => sum + g.teams.length, 0)
        // Con una sola categoría el encabezado de rama repetiría el del panel.
        const showBranch = branchGroups.length > 1
        return (
          <section key={branch} aria-label={branch} className="grid gap-3.5">
            {showBranch && (
              <div className="flex items-baseline gap-3 border-l-[6px] border-section-accent pl-3">
                <h3 className="font-heading text-3xl font-extrabold uppercase leading-none text-foreground">{branch}</h3>
                <span className="text-sm text-muted-foreground">{teamCount(branchTotal)}</span>
              </div>
            )}
            <div className="grid gap-4 md:grid-cols-2">
              {branchGroups.map((group) => {
                const headingId = `inscriptos-${group.categorySlug}`
                const Heading = showBranch ? "h4" : "h3"
                return (
                  <section
                    key={group.categorySlug}
                    aria-labelledby={headingId}
                    className="min-w-0 rounded-lg border-[1.5px] border-t-[5px] border-border border-t-board bg-card dark:border-t-primary p-3.5 shadow-[0_1px_2px_rgb(19_36_26/0.06),0_6px_16px_rgb(19_36_26/0.05)] sm:p-4"
                  >
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <Heading id={headingId} className="font-heading text-2xl font-extrabold uppercase leading-none text-foreground">
                        {group.categoryName}
                      </Heading>
                      <span className="shrink-0 rounded-full bg-muted px-2.5 py-0.5 text-[13px] font-semibold tabular-nums text-muted-foreground">
                        {teamCount(group.teams.length)}
                      </span>
                    </div>
                    <ul className="grid gap-2 min-[30rem]:grid-cols-2 md:grid-cols-1 lg:grid-cols-2">
                      {group.teams.map((team) => (
                        <li key={team.slug} className="min-w-0">
                          <Link
                            href={teamHref(seasonSlug, group.categorySlug, team.slug)}
                            className="group flex h-full min-h-12 items-center justify-between gap-2 rounded-md border-[1.5px] border-border bg-background px-3 py-2 text-[15px] font-semibold leading-tight text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary [@media(hover:hover)]:hover:border-border-strong [@media(hover:hover)]:hover:bg-card"
                          >
                            <span className="min-w-0 text-pretty [overflow-wrap:anywhere]">{team.name}</span>
                            <ChevronRight
                              aria-hidden="true"
                              className="size-4 shrink-0 text-muted-foreground transition-transform [@media(hover:hover)]:group-hover:translate-x-0.5"
                            />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </section>
                )
              })}
            </div>
          </section>
        )
      })}
    </section>
  )
}
