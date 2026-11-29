import Link from "next/link"
import { ArrowLeft, Crown } from "lucide-react"
import type { TeamDetail } from "@/lib/team-detail-types"
import { categoryHref } from "@/lib/tournament/seasonRoutes"
import { formatDate } from "@/lib/utils"
import { seasonFromSlug } from "./season-theme"
import { PlayedDateCard } from "./PlayedDateCard"
import { MedalFicha } from "./medals/medal-ficha"
import { TeamMedals } from "./medals/medal-badges"
import { medalDescription } from "@/lib/liga/medals/label"
import { initials, splitRoster } from "@/lib/liga/teamListing"

function dateLabel(value: string) {
  return formatDate(value, { month: "short", utc: true, emptyLabel: "Fecha a confirmar" })
}

export function TeamDetailView({ team }: { team: TeamDetail }) {
  const season = seasonFromSlug(team.seasonSlug)
  const roster = splitRoster(team.roster, team.captain)
  const winRate = team.stats.played > 0 ? Math.round((team.stats.won / team.stats.played) * 100) : 0
  const stats = [
    ["Posición", team.stats.position ? `${team.stats.position}° / ${team.stats.totalTeams}` : "—"],
    ["Puntos", String(team.stats.points)],
    ["Jugados", String(team.stats.played)],
    ["Ganados", String(team.stats.won)],
    ["Perdidos", String(team.stats.lost)],
    ["Efectividad", `${winRate}%`],
    ["Canchas", `${team.stats.courtsFor}–${team.stats.courtsAgainst}`],
  ]
  return <main data-identity={season === "neutro" ? undefined : `liga-${season}`} className="min-h-screen bg-background">
    <header className="liga-team-header" data-identity={season === "neutro" ? undefined : `liga-${season}`}>
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <Link href={team.back?.href ?? categoryHref(team.seasonSlug, team.categorySlug)} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary"><ArrowLeft aria-hidden="true" className="size-4" /> {team.back?.label ?? team.categoryLabel}</Link>
        <p className="liga-team-kicker mt-5 text-xs font-bold uppercase tracking-[0.2em]">Temporada de {season === "neutro" ? "Liga" : season} · Equipo</p>
        <h1 className="mt-1 font-heading text-4xl font-extrabold text-balance text-foreground sm:text-6xl">{team.name}</h1>
        <p className="mt-3 inline-flex items-center gap-2 text-sm text-muted-foreground"><Crown aria-hidden="true" className="size-4 text-primary" /> Capitán: <strong className="text-foreground">{team.captain}</strong></p>
      </div>
    </header>
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-8 sm:px-6">
      {team.medals.length > 0 && (
        <section aria-labelledby="palmares-titulo">
          <h2 id="palmares-titulo" className="mb-3 font-heading text-2xl font-bold">Palmarés en la Liga</h2>
          <ul className="liga-palmares">
            {team.medals.map((medal, index) => (
              <li key={`${medal.tournamentSlug}-${medal.categorySlug}-${medal.place}-${index}`}>
                <MedalFicha place={medal.place} text={medalDescription(medal)} />
              </li>
            ))}
          </ul>
        </section>
      )}
      <section aria-label="Números del equipo" className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {stats.map(([label, value]) => <div key={label} className="border-t-2 border-primary bg-card p-4"><p className="font-heading text-2xl font-extrabold tabular-nums text-foreground">{value}</p><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</p></div>)}
      </section>
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-10">
          <section><h2 className="mb-4 border-b border-border pb-3 font-heading text-2xl font-bold">Fechas jugadas</h2>
            {team.played.length === 0 ? <p className="text-sm text-muted-foreground">Todavía no hay fechas jugadas.</p> : <div className="space-y-2">
              {team.played.map((date, index) => <PlayedDateCard key={`${date.round}-${index}`} date={date} label={dateLabel(date.date)} />)}
            </div>}
          </section>
          <section><h2 className="mb-4 border-b border-border pb-3 font-heading text-2xl font-bold">Próximas fechas</h2>
            {team.pending.length === 0 ? <p className="text-sm text-muted-foreground">No hay fechas pendientes por el momento.</p> : <ul className="space-y-2">{team.pending.map((date, index) => <li key={`${date.round}-${index}`} className="flex min-h-16 flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-card px-4 py-3"><span><span className="block text-xs text-muted-foreground">{date.round}{date.rescheduled && <span className="ml-1 font-semibold text-accent">· Reprogramado</span>}</span><strong className="font-heading">vs {date.opponent}</strong><TeamMedals teamId={date.opponentId} /></span><span className="text-sm font-semibold tabular-nums text-primary">{dateLabel(date.date)}{date.time !== "—" ? ` · ${date.time.slice(0, 5)} hs` : ""}</span></li>)}</ul>}
          </section>
        </div>
        <aside>
          <section aria-labelledby="buena-fe-titulo" className="overflow-hidden rounded-lg border-[1.5px] border-border bg-card shadow-[0_1px_2px_rgb(19_36_26/0.06),0_6px_16px_rgb(19_36_26/0.06)]">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-b-4 border-section-accent bg-board px-4 py-3.5 text-board-foreground">
              <h2 id="buena-fe-titulo" className="max-w-full shrink-0 font-heading text-2xl font-extrabold uppercase leading-none">Lista de buena fe</h2>
              <span className="shrink-0 rounded-full bg-board-foreground/15 px-2.5 py-0.5 text-[13px] font-semibold tabular-nums">
                {team.roster.length} {team.roster.length === 1 ? "jugador" : "jugadores"}
              </span>
            </div>
            {roster.captain && (
              <div className="flex items-center gap-3 border-b-[1.5px] border-section-accent bg-[color-mix(in_srgb,var(--section-accent)_18%,var(--card))] px-4 py-3.5">
                <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-section-accent font-heading text-[15px] font-bold text-[#13241a]">{initials(roster.captain)}</span>
                <span className="grid min-w-0">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.08em] text-foreground"><Crown aria-hidden="true" className="size-3.5" /> Capitán</span>
                  <strong className="text-pretty text-[17px] leading-tight">{roster.captain}</strong>
                </span>
              </div>
            )}
            {roster.players.length > 0 && (
              <ul className="divide-y divide-border">
                {roster.players.map((name, index) => (
                  <li key={`${name}-${index}`} className="flex min-h-12 items-center gap-3 px-4 py-2 text-[15px] font-medium">
                    <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-muted font-heading text-[15px] font-bold text-foreground">{initials(name)}</span>
                    <span className="min-w-0 text-pretty">{name}</span>
                  </li>
                ))}
              </ul>
            )}
            {team.roster.length === 0 && <p className="px-4 py-4 text-sm text-muted-foreground">Todavía no hay jugadores cargados.</p>}
          </section>
        </aside>
      </div>
    </div>
  </main>
}
