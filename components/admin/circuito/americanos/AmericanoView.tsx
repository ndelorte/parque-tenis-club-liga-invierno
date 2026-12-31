import { BelowMinimum } from "@/components/admin/circuito/registrations/RegistrationsSection"
import { RegistrationSettings } from "@/components/admin/circuito/registrations/RegistrationSettings"
import { RegistrationsList } from "@/components/admin/circuito/registrations/RegistrationsList"
import { Notice } from "@/components/admin/states"
import { americanoEntrants, categoryOptions, entrantId, resultRows } from "@/lib/circuito/americanoPanel"
import { americanoSlug } from "@/lib/circuito/americanoPages"
import { americanoCategories, awardsPoints, openRegistrationProblem } from "@/lib/circuito/americanos"
import { MIGRATION_036_MESSAGE } from "@/lib/circuito/pendingMigrations"
import { categoriesBelowMinimum } from "@/lib/circuito/registration/minimum"
import { buildRegistrationsPanel } from "@/lib/circuito/registration/panel"
import { categoryFullName } from "@/lib/circuito/tournamentLanding"
import type { AmericanoPanelDetail } from "@/lib/data/circuito/americanos"
import type { AmericanoRegistration } from "@/lib/data/circuito/registrations"
import type { NamedPlayer } from "@/lib/players/similarNames"
import { CategoriesForm, DateForm } from "./AmericanoSettings"
import { ResultsForm } from "./ResultsForm"
import { WinnerForm } from "./WinnerForm"

export interface AmericanoViewProps {
  americano: AmericanoPanelDetail
  registrations: AmericanoRegistration[] | null // null: no se pudieron leer
  players: NamedPlayer[]
  today: string // "AAAA-MM-DD"
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="mb-10 grid gap-5">
      <h2 id={id} className="scroll-mt-36 font-heading text-2xl font-extrabold uppercase md:scroll-mt-24">
        {title}
      </h2>
      {children}
    </section>
  )
}

/** Un americano en el panel. Recibe todo leído: no consulta la base. */
export function AmericanoView({ americano, registrations, players, today }: AmericanoViewProps) {
  const { id, date, kind, status, registrationOpen, closesOn, winnerTeam } = americano
  const published = status === "finished"
  const dateSection = (
    <Section id="fecha" title="Fecha">
      <DateForm americanoId={id} date={date} published={published} />
    </Section>
  )
  if (!awardsPoints(kind)) {
    return (
      <>
        {dateSection}
        <Section id="resultado" title="Resultado">
          <WinnerForm americanoId={id} date={date} today={today} winnerTeam={winnerTeam} published={published} />
        </Section>
      </>
    )
  }

  const event = { type: "americano" as const, id, slug: americanoSlug({ date, kind }) }
  const type = kind === "single" ? ("single" as const) : ("dobles" as const)
  // Sin cuadro, en el orden de las categorías del Circuito.
  const categories = americanoCategories(kind, Number(date.slice(0, 4))).flatMap(({ slug, name }) => {
    const own = americano.categories.find((c) => c.slug === slug)
    return own ? [{ id: own.id, slug, name, type, draw_size: null, results: own.results }] : []
  })
  const entrants = americanoEntrants(registrations ?? [], players)
  const entries = (registrations ?? []).flatMap((r) => r.entries)
  const perCategory = registrations && new Map(categories.map((c) => [c.id, entries.filter((e) => e.categoryId === c.id).length]))
  const model = buildRegistrationsPanel({
    registrations: (registrations ?? []).map((r) => ({
      ...r,
      entries: r.entries.map((e) => ({
        ...e,
        participantId: e.playerIds.length > 0 ? entrantId(e.categoryId, e.playerIds) : undefined,
      })),
    })),
    categories,
    participants: entrants.map((e) => ({
      id: e.id,
      category_id: e.categoryId,
      player_id: e.players[0].id,
      player_2_id: e.players[1]?.id ?? null,
      display_name: e.players.map((p) => p.displayName).join(" / "),
    })),
    players,
    titles: new Map(), // el aviso de ascenso es de los torneos mensuales (A8)
  })
  const belowMinimum =
    registrations && !published
      ? categoriesBelowMinimum(
          { registration_open: registrationOpen },
          categories,
          entrants.map((e) => ({ categoryId: e.categoryId, status: "confirmed" as const })),
        )
      : []

  return (
    <>
      {dateSection}
      <Section id="categorias" title="Categorías">
        <CategoriesForm americanoId={id} options={categoryOptions(americano, perCategory)} published={published} />
      </Section>

      <Section id="inscripciones" title="Inscripciones">
        <RegistrationSettings
          event={event}
          open={registrationOpen}
          closesOn={closesOn}
          finished={published}
          problem={openRegistrationProblem({ kind, status, categories: categories.length })}
        />
        {winnerTeam === undefined && <Notice variant="error" title={MIGRATION_036_MESSAGE} />}
        {registrations ? (
          <>
            {belowMinimum.length > 0 && (
              <BelowMinimum
                items={belowMinimum}
                unit={kind === "single" ? "confirmados" : "parejas confirmadas"}
                counted="Cuentan las inscripciones confirmadas."
              />
            )}
            <RegistrationsList event={event} model={model} players={players} />
          </>
        ) : (
          <Notice variant="error" title="No se pudieron leer las inscripciones">
            Actualizá la página para volver a intentar.
          </Notice>
        )}
      </Section>

      <Section id="resultados" title="Resultados">
        <ResultsForm
          americano={{ id, date, kind, published }}
          today={today}
          categories={categories.map((c) => ({
            id: c.id,
            name: categoryFullName(c),
            rows: resultRows(registrations && entrants.filter((e) => e.categoryId === c.id), c.results),
          }))}
          unreadEntrants={!registrations}
          players={players}
        />
      </Section>
    </>
  )
}
